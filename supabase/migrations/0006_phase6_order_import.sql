-- Phase 6: import orders from a CSV file exported by any store (or a spreadsheet).
-- Imported orders go through save_order, so stock, money entries and customer history update
-- exactly like hand-entered orders. Every import can be undone.

-- ─────────────────────────────────────────────────────────────
-- Imports (one row per uploaded file)
-- ─────────────────────────────────────────────────────────────
create table public.order_imports (
  id               uuid primary key default gen_random_uuid(),
  file_name        text not null check (char_length(file_name) between 1 and 200),
  channel_id       uuid references public.sales_channels (id) on delete set null,
  order_count      int not null default 0,
  skipped_count    int not null default 0, -- already imported before
  contacts_created int not null default 0,
  products_created int not null default 0,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index order_imports_created_idx on public.order_imports (created_at desc);

-- The store's own order number (e.g. Etsy 3011234567 or Shopify #1042). One per channel, so the
-- same file can be uploaded twice without making duplicates.
alter table public.orders
  add column external_ref text check (external_ref is null or char_length(external_ref) between 1 and 100),
  add column import_id uuid references public.order_imports (id) on delete set null;
create unique index orders_external_ref_unique
  on public.orders (coalesce(channel_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(external_ref))
  where external_ref is not null;
create index orders_import_idx on public.orders (import_id);

-- Contacts and products the import created, so Undo can remove them again (if nothing else uses them).
alter table public.contacts add column import_id uuid references public.order_imports (id) on delete set null;
alter table public.products add column import_id uuid references public.order_imports (id) on delete set null;

-- Column choices are remembered per channel ("Lineitem name" → product, …).
alter table public.sales_channels add column import_mapping jsonb;

-- ─────────────────────────────────────────────────────────────
-- import_orders: everything in one transaction (all orders or none).
-- p = { file_name, channel_id, mapping, create_contacts,
--       new_products: [{ key, name, sku, fulfillment, price_cents, cost_cents }],
--       orders: [{ ref, order_date, status, discount_cents, shipping_charged_cents, tax_cents, fees_cents,
--                  customer: { email, first_name, last_name } | null,
--                  items: [{ product_id | product_key | null, description, quantity, unit_price_cents }] }] }
-- ─────────────────────────────────────────────────────────────
create or replace function public.import_orders(p jsonb)
returns jsonb language plpgsql as $$
declare
  v_import   uuid;
  v_channel  uuid := nullif(p->>'channel_id', '')::uuid;
  v_products jsonb := '{}'::jsonb; -- new product key → id
  v_pid      uuid;
  np         jsonb;
  o          jsonb;
  c          jsonb;
  v_contact  uuid;
  v_email    text;
  v_first    text;
  v_last     text;
  v_items    jsonb;
  v_order    uuid;
  n_orders   int := 0;
  n_skipped  int := 0;
  n_contacts int := 0;
  n_products int := 0;
begin
  if v_channel is null then raise exception 'Pick the sales channel these orders came from.'; end if;

  insert into public.order_imports (file_name, channel_id, created_by)
  values (left(coalesce(nullif(p->>'file_name', ''), 'orders.csv'), 200), v_channel, auth.uid())
  returning id into v_import;

  -- New products chosen in the preview.
  for np in select * from jsonb_array_elements(coalesce(p->'new_products', '[]'::jsonb)) loop
    insert into public.products (name, sku, fulfillment, price_cents, pod_base_cost_cents, unit_cost_cents, created_by, import_id)
    values (left(np->>'name', 120), nullif(np->>'sku', ''), (np->>'fulfillment')::public.fulfillment_type,
            coalesce((np->>'price_cents')::int, 0),
            case when np->>'fulfillment' = 'pod' then nullif(np->>'cost_cents', '')::int end,
            case when np->>'fulfillment' = 'inhouse' then nullif(np->>'cost_cents', '')::int end,
            auth.uid(), v_import)
    returning id into v_pid;
    v_products := v_products || jsonb_build_object(np->>'key', v_pid);
    n_products := n_products + 1;
  end loop;

  for o in select * from jsonb_array_elements(coalesce(p->'orders', '[]'::jsonb)) loop
    -- Already imported (same store order number for this channel)? Skip it.
    if exists (select 1 from public.orders x
                where x.external_ref is not null and lower(x.external_ref) = lower(o->>'ref')
                  and x.channel_id is not distinct from v_channel) then
      n_skipped := n_skipped + 1;
      continue;
    end if;

    -- Customer: match by email, then by exact name (only if exactly one contact has it), else create.
    v_contact := null;
    c := o->'customer';
    if c is not null and jsonb_typeof(c) = 'object' then
      v_email := nullif(lower(trim(c->>'email')), '');
      v_first := nullif(trim(c->>'first_name'), '');
      v_last  := nullif(trim(c->>'last_name'), '');
      if v_email is not null then
        select id into v_contact from public.contacts where email = v_email;
      elsif v_first is not null then
        select min(id::text)::uuid into v_contact from public.contacts
         where lower(first_name) = lower(v_first) and lower(coalesce(last_name, '')) = lower(coalesce(v_last, ''))
        having count(*) = 1;
      end if;
      if v_contact is null and coalesce((p->>'create_contacts')::boolean, true) and (v_email is not null or v_first is not null) then
        insert into public.contacts (first_name, last_name, email, type, source, status, created_by, import_id)
        values (left(coalesce(v_first, split_part(v_email, '@', 1)), 80), left(v_last, 80), v_email, 'customer',
                'Order import', 'lead', auth.uid(), v_import)
        returning id into v_contact;
        n_contacts := n_contacts + 1;
      end if;
    end if;

    -- Lines: resolve new-product keys to the products created above.
    select coalesce(jsonb_agg(jsonb_build_object(
             'product_id', coalesce(nullif(i->>'product_id', ''), v_products->>(i->>'product_key')),
             'description', i->>'description',
             'quantity', (i->>'quantity')::int,
             'unit_price_cents', (i->>'unit_price_cents')::int)), '[]'::jsonb)
      into v_items
      from jsonb_array_elements(o->'items') i;
    if jsonb_array_length(v_items) = 0 then
      raise exception 'Order % has no items.', o->>'ref';
    end if;

    v_order := public.save_order(jsonb_build_object(
      'contact_id', v_contact, 'channel_id', v_channel, 'order_date', o->>'order_date', 'status', o->>'status',
      'discount_cents', coalesce((o->>'discount_cents')::int, 0),
      'shipping_charged_cents', coalesce((o->>'shipping_charged_cents')::int, 0),
      'tax_cents', coalesce((o->>'tax_cents')::int, 0),
      'fees_cents', coalesce((o->>'fees_cents')::int, 0),
      'notes', 'Imported from ' || coalesce(nullif(p->>'file_name', ''), 'a CSV file'),
      'items', v_items));
    update public.orders set external_ref = left(o->>'ref', 100), import_id = v_import where id = v_order;
    n_orders := n_orders + 1;
  end loop;

  if n_orders = 0 and n_products = 0 then
    delete from public.order_imports where id = v_import;
    v_import := null;
  else
    update public.order_imports
       set order_count = n_orders, skipped_count = n_skipped, contacts_created = n_contacts, products_created = n_products
     where id = v_import;
  end if;

  if p ? 'mapping' then
    update public.sales_channels set import_mapping = p->'mapping' where id = v_channel;
  end if;

  return jsonb_build_object('import_id', v_import, 'imported', n_orders, 'skipped', n_skipped,
                            'contacts_created', n_contacts, 'products_created', n_products);
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- undo_import: removes the import's orders (putting stock and money back, like deleting them one by one),
-- then the contacts and products it created if nothing else uses them.
-- ─────────────────────────────────────────────────────────────
create or replace function public.undo_import(p_import_id uuid)
returns jsonb language plpgsql as $$
declare
  r          record;
  v_touched  uuid[] := '{}';
  n_orders   int := 0;
  n_contacts int := 0;
  n_products int := 0;
begin
  if not exists (select 1 from public.order_imports where id = p_import_id) then
    raise exception 'Import not found (it may already have been undone).';
  end if;

  for r in select id, contact_id from public.orders where import_id = p_import_id loop
    perform public.delete_order(r.id);
    if r.contact_id is not null then v_touched := v_touched || r.contact_id; end if;
    n_orders := n_orders + 1;
  end loop;

  delete from public.contacts c
   where c.import_id = p_import_id
     and not exists (select 1 from public.orders x where x.contact_id = c.id)
     and not exists (select 1 from public.interactions x where x.contact_id = c.id)
     and not exists (select 1 from public.deals x where x.contact_id = c.id)
     and not exists (select 1 from public.tasks x where x.contact_id = c.id)
     and not exists (select 1 from public.events x where x.contact_id = c.id)
     and not exists (select 1 from public.products x where x.supplier_id = c.id);
  get diagnostics n_contacts = row_count;

  delete from public.products pr
   where pr.import_id = p_import_id
     and not exists (select 1 from public.order_items x where x.product_id = pr.id)
     and not exists (select 1 from public.restocks x where x.product_id = pr.id)
     and not exists (select 1 from public.stock_movements x where x.product_id = pr.id and x.reason not in ('sale', 'sale_reversal'))
     and not exists (select 1 from public.tasks x where x.product_id = pr.id)
     and not exists (select 1 from public.events x where x.product_id = pr.id);
  get diagnostics n_products = row_count;

  -- Customers that keep existing: recount, so someone who only had imported orders is a lead again.
  update public.contacts c
     set status = case
           when k.n >= 2 then 'repeat_customer'::public.contact_status
           when k.n = 1 then 'customer'::public.contact_status
           else 'lead'::public.contact_status end
    from (select ct.id, (select count(*) from public.orders x
                          where x.contact_id = ct.id and x.status in ('paid','in_production','shipped','delivered')) as n
            from public.contacts ct where ct.id = any(v_touched)) k
   where c.id = k.id and c.status in ('customer', 'repeat_customer');

  delete from public.order_imports where id = p_import_id;
  return jsonb_build_object('orders', n_orders, 'contacts', n_contacts, 'products', n_products);
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Security
-- ─────────────────────────────────────────────────────────────
alter table public.order_imports enable row level security;
revoke all on public.order_imports from anon;
grant select, insert, update, delete on public.order_imports to authenticated;
create policy "partners manage order_imports" on public.order_imports for all to authenticated using (true) with check (true);

revoke execute on function public.import_orders(jsonb), public.undo_import(uuid) from public, anon;
grant execute on function public.import_orders(jsonb), public.undo_import(uuid) to authenticated;
