-- Phase 2: sales channels, products, inventory, orders, and the money ledger.
-- All money is stored in CENTS (whole numbers) to avoid rounding errors. $12.50 → 1250.

-- ─────────────────────────────────────────────────────────────
-- Sales channels (where an order came from) and their fee rules.
-- Fees are estimated as  percent of order total + fixed amount  and can be edited on each order.
-- ─────────────────────────────────────────────────────────────
create table public.sales_channels (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 1 and 60),
  fee_percent     numeric(5,2) not null default 0 check (fee_percent >= 0 and fee_percent < 100),
  fee_fixed_cents int not null default 0 check (fee_fixed_cents >= 0),
  is_default      boolean not null default false, -- used for product margin estimates
  active          boolean not null default true,
  sort_order      int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index sales_channels_name_unique on public.sales_channels (lower(name));
create unique index sales_channels_one_default on public.sales_channels (is_default) where is_default;
create trigger sales_channels_updated_at before update on public.sales_channels
  for each row execute function public.set_updated_at();

insert into public.sales_channels (name, fee_percent, fee_fixed_cents, is_default, sort_order) values
  ('Online store',          2.90, 30, true,  0),
  ('Etsy',                  9.50, 45, false, 1),
  ('In person / market',    0.00,  0, false, 2),
  ('Direct (e-Transfer)',   0.00,  0, false, 3),
  ('Wholesale',             0.00,  0, false, 4);

-- ─────────────────────────────────────────────────────────────
-- Ledger categories (income and expense types). Budgets (Phase 4) use these too.
-- affects_profit = false for money that leaves the bank but isn't a cost yet
-- (buying stock: it becomes a cost — COGS — only when the item sells).
-- ─────────────────────────────────────────────────────────────
create type public.ledger_kind as enum ('income', 'expense');

create table public.ledger_categories (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 1 and 60),
  kind           public.ledger_kind not null,
  affects_profit boolean not null default true,
  system_key     text unique, -- set for categories the app fills automatically
  sort_order     int not null default 0,
  created_at     timestamptz not null default now()
);
create unique index ledger_categories_name_unique on public.ledger_categories (kind, lower(name));

insert into public.ledger_categories (name, kind, affects_profit, system_key, sort_order) values
  ('Sales',                         'income',  true,  'sales',      0),
  ('Other income',                  'income',  true,  null,         1),
  ('Cost of goods sold (COGS)',     'expense', true,  'cogs',       0),
  ('Platform & payment fees',       'expense', true,  'fees',       1),
  ('Inventory purchases',           'expense', false, 'inventory',  2),
  ('Ads & marketing',               'expense', true,  null,         3),
  ('Samples',                       'expense', true,  null,         4),
  ('Packaging & shipping supplies', 'expense', true,  null,         5),
  ('Software & subscriptions',      'expense', true,  null,         6),
  ('Design tools',                  'expense', true,  null,         7),
  ('Other expenses',                'expense', true,  null,         8);

-- ─────────────────────────────────────────────────────────────
-- Products
-- ─────────────────────────────────────────────────────────────
create type public.fulfillment_type as enum ('pod', 'inhouse');

create table public.products (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null check (char_length(name) between 1 and 120),
  sku                     text,
  category                text,
  photo_path              text, -- file path inside the "product-photos" storage bucket
  price_cents             int not null default 0 check (price_cents >= 0),
  fulfillment             public.fulfillment_type not null,
  active                  boolean not null default true,
  -- Print-on-demand costs (per unit)
  pod_base_cost_cents     int check (pod_base_cost_cents >= 0),
  pod_shipping_cost_cents int check (pod_shipping_cost_cents >= 0),
  pod_provider            text,
  -- In-house costs and stock
  unit_cost_cents         int check (unit_cost_cents >= 0), -- running average, updated by restocks
  stock_qty               int not null default 0,           -- kept in sync from stock_movements; never edit directly
  reorder_level           int check (reorder_level >= 0),
  supplier_id             uuid references public.contacts (id) on delete set null,
  notes                   text,
  created_by              uuid references public.profiles (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create unique index products_sku_unique on public.products (lower(sku)) where sku is not null;
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Orders and their line items
-- ─────────────────────────────────────────────────────────────
create type public.order_status as enum ('paid', 'in_production', 'shipped', 'delivered', 'cancelled', 'refunded');

create table public.orders (
  id                     uuid primary key default gen_random_uuid(),
  order_number           bigint generated always as identity (start with 1001) unique,
  contact_id             uuid references public.contacts (id) on delete set null,
  channel_id             uuid references public.sales_channels (id) on delete set null,
  order_date             date not null default current_date,
  status                 public.order_status not null default 'paid',
  subtotal_cents         int not null default 0, -- sum of lines (calculated)
  discount_cents         int not null default 0 check (discount_cents >= 0),
  shipping_charged_cents int not null default 0 check (shipping_charged_cents >= 0),
  tax_cents              int not null default 0 check (tax_cents >= 0),
  fees_cents             int not null default 0 check (fees_cents >= 0),
  total_cents            int not null default 0, -- subtotal − discount + shipping + tax (calculated)
  tracking_number        text,
  notes                  text,
  created_by             uuid references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index orders_contact_idx on public.orders (contact_id);
create index orders_date_idx on public.orders (order_date desc);
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  product_id       uuid references public.products (id) on delete set null,
  description      text not null, -- product name at the time of sale
  quantity         int not null check (quantity > 0),
  unit_price_cents int not null check (unit_price_cents >= 0),
  fulfillment      public.fulfillment_type not null, -- snapshot at time of sale
  unit_cost_cents  int not null default 0 check (unit_cost_cents >= 0), -- COGS per unit, frozen at time of sale
  sort_order       int not null default 0
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

-- ─────────────────────────────────────────────────────────────
-- Inventory (in-house products only)
-- ─────────────────────────────────────────────────────────────
create table public.restocks (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.products (id) on delete cascade,
  supplier_id     uuid references public.contacts (id) on delete set null,
  quantity        int not null check (quantity > 0),
  unit_cost_cents int not null check (unit_cost_cents >= 0),
  restock_date    date not null default current_date,
  note            text,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index restocks_product_idx on public.restocks (product_id, restock_date desc);

create type public.stock_reason as enum
  ('sale', 'sale_reversal', 'restock', 'damaged', 'count_correction', 'sample', 'other');

-- Every change to stock is a row here; products.stock_qty is the running total.
create table public.stock_movements (
  id           bigint generated always as identity primary key,
  product_id   uuid not null references public.products (id) on delete cascade,
  qty_change   int not null check (qty_change <> 0),
  reason       public.stock_reason not null,
  order_id     uuid references public.orders (id) on delete set null,
  restock_id   uuid references public.restocks (id) on delete set null,
  note         text,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index stock_movements_product_idx on public.stock_movements (product_id, created_at desc);
create index stock_movements_order_idx on public.stock_movements (order_id);

create or replace function public.apply_stock_movement()
returns trigger language plpgsql as $$
begin
  update public.products set stock_qty = stock_qty + new.qty_change where id = new.product_id;
  return new;
end;
$$;
create trigger stock_movements_apply after insert on public.stock_movements
  for each row execute function public.apply_stock_movement();

-- ─────────────────────────────────────────────────────────────
-- Ledger: every income and expense entry (manual ones arrive with Budgeting in Phase 4).
-- ─────────────────────────────────────────────────────────────
create type public.ledger_source as enum ('manual', 'order', 'restock');

create table public.ledger_entries (
  id           uuid primary key default gen_random_uuid(),
  entry_date   date not null,
  kind         public.ledger_kind not null,
  category_id  uuid not null references public.ledger_categories (id),
  amount_cents int not null check (amount_cents > 0),
  gst_cents    int not null default 0 check (gst_cents >= 0),
  description  text,
  source       public.ledger_source not null default 'manual',
  order_id     uuid references public.orders (id) on delete cascade,
  restock_id   uuid references public.restocks (id) on delete cascade,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index ledger_entries_date_idx on public.ledger_entries (entry_date);
create index ledger_entries_order_idx on public.ledger_entries (order_id);
create trigger ledger_entries_updated_at before update on public.ledger_entries
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Automation. These functions run inside one database transaction each,
-- so money and stock can never end up half-updated.
-- ─────────────────────────────────────────────────────────────

create or replace function public.category_id_for(p_key text)
returns uuid language sql stable as $$
  select id from public.ledger_categories where system_key = p_key
$$;

-- Brings an order's money entries, stock and totals in line with its current lines and status.
-- Safe to run any number of times.
--   Paid / In production / Shipped / Delivered → Sales income, COGS and fees are recorded.
--   Shipped / Delivered                         → in-house items are taken out of stock.
--   Cancelled                                   → no money entries; stock put back.
--   Refunded                                    → income and COGS removed, fees kept (processors
--                                                 usually don't return them); stock put back.
create or replace function public.sync_order_effects(p_order_id uuid)
returns void language plpgsql as $$
declare
  o            public.orders;
  v_subtotal   int;
  v_cogs       int;
  v_active     boolean;
  v_deduct     boolean;
  v_label      text;
  r            record;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then return; end if;

  select coalesce(sum(quantity * unit_price_cents), 0), coalesce(sum(quantity * unit_cost_cents), 0)
    into v_subtotal, v_cogs
    from public.order_items where order_id = p_order_id;

  update public.orders
     set subtotal_cents = v_subtotal,
         total_cents    = v_subtotal - discount_cents + shipping_charged_cents + tax_cents
   where id = p_order_id
   returning * into o;

  v_active := o.status in ('paid', 'in_production', 'shipped', 'delivered');
  v_deduct := o.status in ('shipped', 'delivered');
  v_label  := 'Order #' || o.order_number;

  -- Money: rebuild this order's automatic entries from scratch.
  delete from public.ledger_entries where order_id = p_order_id and source = 'order';

  if v_active and (o.total_cents - o.tax_cents) > 0 then
    insert into public.ledger_entries (entry_date, kind, category_id, amount_cents, gst_cents, description, source, order_id, created_by)
    values (o.order_date, 'income', public.category_id_for('sales'), o.total_cents - o.tax_cents, o.tax_cents,
            v_label || ' sales', 'order', o.id, auth.uid());
  end if;
  if v_active and v_cogs > 0 then
    insert into public.ledger_entries (entry_date, kind, category_id, amount_cents, description, source, order_id, created_by)
    values (o.order_date, 'expense', public.category_id_for('cogs'), v_cogs, v_label || ' cost of goods', 'order', o.id, auth.uid());
  end if;
  if (v_active or o.status = 'refunded') and o.fees_cents > 0 then
    insert into public.ledger_entries (entry_date, kind, category_id, amount_cents, description, source, order_id, created_by)
    values (o.order_date, 'expense', public.category_id_for('fees'), o.fees_cents, v_label || ' fees', 'order', o.id, auth.uid());
  end if;

  -- Stock: for each in-house product, compare what SHOULD be taken out of stock with what already was.
  for r in
    with wanted as (
      select product_id, case when v_deduct then -sum(quantity) else 0 end as qty
        from public.order_items
       where order_id = p_order_id and fulfillment = 'inhouse' and product_id is not null
       group by product_id
    ), done as (
      select product_id, sum(qty_change) as qty
        from public.stock_movements
       where order_id = p_order_id
       group by product_id
    )
    select coalesce(w.product_id, d.product_id) as product_id,
           coalesce(w.qty, 0) - coalesce(d.qty, 0) as diff
      from wanted w full join done d on d.product_id = w.product_id
  loop
    if r.diff <> 0 and exists (select 1 from public.products where id = r.product_id) then
      insert into public.stock_movements (product_id, qty_change, reason, order_id, note, created_by)
      values (r.product_id, r.diff, case when r.diff < 0 then 'sale' else 'sale_reversal' end,
              p_order_id, v_label, auth.uid());
    end if;
  end loop;

  -- Customers: a paid order turns a lead into a customer; a second order makes them a repeat customer.
  if v_active and o.contact_id is not null then
    update public.contacts c
       set status = case
             when (select count(*) from public.orders x
                    where x.contact_id = c.id and x.status in ('paid','in_production','shipped','delivered')) >= 2
               then 'repeat_customer'::public.contact_status
             else 'customer'::public.contact_status end
     where c.id = o.contact_id and c.status in ('lead', 'customer', 'inactive');
  end if;
end;
$$;

-- Creates or updates an order and its lines in one go, then applies the effects above.
-- Cost of each line is frozen when the line is first saved (or when its product changes).
create or replace function public.save_order(p jsonb)
returns uuid language plpgsql as $$
declare
  v_id    uuid := nullif(p->>'id', '')::uuid;
  v_keep  uuid[];
  item    jsonb;
  v_pos   int := 0;
  v_item_id uuid;
  prod    public.products;
  old_item public.order_items;
begin
  if v_id is null then
    insert into public.orders (contact_id, channel_id, order_date, status, discount_cents, shipping_charged_cents,
                               tax_cents, fees_cents, tracking_number, notes, created_by)
    values (nullif(p->>'contact_id','')::uuid, nullif(p->>'channel_id','')::uuid, (p->>'order_date')::date,
            (p->>'status')::public.order_status, (p->>'discount_cents')::int, (p->>'shipping_charged_cents')::int,
            (p->>'tax_cents')::int, (p->>'fees_cents')::int, nullif(p->>'tracking_number',''), nullif(p->>'notes',''),
            auth.uid())
    returning id into v_id;
  else
    update public.orders set
      contact_id = nullif(p->>'contact_id','')::uuid,
      channel_id = nullif(p->>'channel_id','')::uuid,
      order_date = (p->>'order_date')::date,
      status = (p->>'status')::public.order_status,
      discount_cents = (p->>'discount_cents')::int,
      shipping_charged_cents = (p->>'shipping_charged_cents')::int,
      tax_cents = (p->>'tax_cents')::int,
      fees_cents = (p->>'fees_cents')::int,
      tracking_number = nullif(p->>'tracking_number',''),
      notes = nullif(p->>'notes','')
    where id = v_id;
    if not found then raise exception 'Order not found'; end if;
  end if;

  -- Remove lines that were deleted in the form.
  select coalesce(array_agg((i->>'id')::uuid), '{}') into v_keep
    from jsonb_array_elements(p->'items') i where nullif(i->>'id','') is not null;
  delete from public.order_items where order_id = v_id and not (id = any(v_keep));

  for item in select * from jsonb_array_elements(p->'items') loop
    v_pos := v_pos + 1;
    select * into prod from public.products where id = nullif(item->>'product_id','')::uuid;
    v_item_id := nullif(item->>'id','')::uuid;
    old_item := null;
    if v_item_id is not null then
      select * into old_item from public.order_items where id = v_item_id and order_id = v_id;
    end if;

    if old_item.id is not null and old_item.product_id is not distinct from prod.id then
      -- Same product as before: keep the frozen cost and fulfillment.
      update public.order_items set
        description = coalesce(nullif(item->>'description',''), old_item.description),
        quantity = (item->>'quantity')::int,
        unit_price_cents = (item->>'unit_price_cents')::int,
        sort_order = v_pos
      where id = v_item_id;
    else
      if old_item.id is not null then delete from public.order_items where id = v_item_id; end if;
      insert into public.order_items (order_id, product_id, description, quantity, unit_price_cents,
                                      fulfillment, unit_cost_cents, sort_order)
      values (v_id, prod.id, coalesce(nullif(item->>'description',''), prod.name, 'Item'),
              (item->>'quantity')::int, (item->>'unit_price_cents')::int,
              coalesce(prod.fulfillment, 'pod'),
              case when prod.fulfillment = 'pod'
                   then coalesce(prod.pod_base_cost_cents, 0) + coalesce(prod.pod_shipping_cost_cents, 0)
                   else coalesce(prod.unit_cost_cents, 0) end,
              v_pos);
    end if;
  end loop;

  perform public.sync_order_effects(v_id);
  return v_id;
end;
$$;

create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status)
returns void language plpgsql as $$
begin
  update public.orders set status = p_status where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  perform public.sync_order_effects(p_order_id);
end;
$$;

-- Deleting an order puts any in-house stock back first; its money entries are removed with it.
create or replace function public.delete_order(p_order_id uuid)
returns void language plpgsql as $$
begin
  update public.orders set status = 'cancelled' where id = p_order_id;
  perform public.sync_order_effects(p_order_id);
  delete from public.orders where id = p_order_id;
end;
$$;

-- Restock: adds stock, updates the running-average unit cost, and records the purchase.
create or replace function public.record_restock(
  p_product_id uuid, p_quantity int, p_unit_cost_cents int, p_restock_date date,
  p_supplier_id uuid default null, p_note text default null)
returns uuid language plpgsql as $$
declare
  prod public.products;
  v_id uuid;
  v_old_qty int;
begin
  select * into prod from public.products where id = p_product_id for update;
  if not found then raise exception 'Product not found'; end if;
  if prod.fulfillment <> 'inhouse' then raise exception 'Print-on-demand products don''t have stock.'; end if;
  if p_quantity <= 0 then raise exception 'Quantity must be at least 1.'; end if;

  insert into public.restocks (product_id, supplier_id, quantity, unit_cost_cents, restock_date, note, created_by)
  values (p_product_id, p_supplier_id, p_quantity, p_unit_cost_cents, p_restock_date, p_note, auth.uid())
  returning id into v_id;

  -- Running average cost: (old stock × old cost + new units × new cost) ÷ total units.
  v_old_qty := greatest(prod.stock_qty, 0);
  update public.products set unit_cost_cents =
    case when prod.unit_cost_cents is null or v_old_qty = 0 then p_unit_cost_cents
         else round((v_old_qty::numeric * prod.unit_cost_cents + p_quantity::numeric * p_unit_cost_cents)
                    / (v_old_qty + p_quantity))::int end
  where id = p_product_id;

  insert into public.stock_movements (product_id, qty_change, reason, restock_id, note, created_by)
  values (p_product_id, p_quantity, 'restock', v_id, p_note, auth.uid());

  if p_quantity * p_unit_cost_cents > 0 then
    insert into public.ledger_entries (entry_date, kind, category_id, amount_cents, description, source, restock_id, created_by)
    values (p_restock_date, 'expense', public.category_id_for('inventory'), p_quantity * p_unit_cost_cents,
            'Restock: ' || p_quantity || ' × ' || prod.name, 'restock', v_id, auth.uid());
  end if;
  return v_id;
end;
$$;

-- Manual stock change (damaged, count correction, sample/giveaway, other).
create or replace function public.adjust_stock(
  p_product_id uuid, p_qty_change int, p_reason public.stock_reason, p_note text default null)
returns void language plpgsql as $$
declare
  prod public.products;
begin
  select * into prod from public.products where id = p_product_id;
  if not found then raise exception 'Product not found'; end if;
  if prod.fulfillment <> 'inhouse' then raise exception 'Print-on-demand products don''t have stock.'; end if;
  if p_qty_change = 0 then raise exception 'Change can''t be zero.'; end if;
  if p_reason in ('sale', 'sale_reversal', 'restock') then
    raise exception 'Use orders or restocks for that kind of change.';
  end if;
  insert into public.stock_movements (product_id, qty_change, reason, note, created_by)
  values (p_product_id, p_qty_change, p_reason, p_note, auth.uid());
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Customer history: one row per contact with orders.
-- Counts only orders that weren't cancelled or refunded.
-- ─────────────────────────────────────────────────────────────
create view public.customer_stats with (security_invoker = true) as
select contact_id,
       count(*)::int                                  as order_count,
       sum(total_cents - tax_cents)::int              as lifetime_spend_cents,
       max(order_date)                                as last_order_date,
       (sum(total_cents - tax_cents) / count(*))::int as average_order_cents
  from public.orders
 where contact_id is not null and status in ('paid', 'in_production', 'shipped', 'delivered')
 group by contact_id;

-- ─────────────────────────────────────────────────────────────
-- Security
-- ─────────────────────────────────────────────────────────────
alter table public.sales_channels    enable row level security;
alter table public.ledger_categories enable row level security;
alter table public.products          enable row level security;
alter table public.orders            enable row level security;
alter table public.order_items       enable row level security;
alter table public.restocks          enable row level security;
alter table public.stock_movements   enable row level security;
alter table public.ledger_entries    enable row level security;

revoke all on public.sales_channels, public.ledger_categories, public.products, public.orders,
  public.order_items, public.restocks, public.stock_movements, public.ledger_entries, public.customer_stats from anon;

grant select, insert, update, delete on public.sales_channels, public.ledger_categories, public.products,
  public.orders, public.order_items, public.restocks, public.ledger_entries to authenticated;
-- Stock history is append-only: rows are added by the functions above, never edited or deleted.
grant select, insert on public.stock_movements to authenticated;
grant select on public.customer_stats to authenticated;

create policy "partners manage sales_channels"    on public.sales_channels    for all to authenticated using (true) with check (true);
create policy "partners manage ledger_categories" on public.ledger_categories for all to authenticated using (true) with check (true);
create policy "partners manage products"          on public.products          for all to authenticated using (true) with check (true);
create policy "partners manage orders"            on public.orders            for all to authenticated using (true) with check (true);
create policy "partners manage order_items"       on public.order_items       for all to authenticated using (true) with check (true);
create policy "partners manage restocks"          on public.restocks          for all to authenticated using (true) with check (true);
create policy "partners read stock_movements"     on public.stock_movements   for select to authenticated using (true);
create policy "partners add stock_movements"      on public.stock_movements   for insert to authenticated with check (true);
create policy "partners manage ledger_entries"    on public.ledger_entries    for all to authenticated using (true) with check (true);

revoke execute on function public.sync_order_effects(uuid), public.save_order(jsonb),
  public.set_order_status(uuid, public.order_status), public.delete_order(uuid),
  public.record_restock(uuid, int, int, date, uuid, text),
  public.adjust_stock(uuid, int, public.stock_reason, text) from public, anon;
grant execute on function public.save_order(jsonb), public.set_order_status(uuid, public.order_status),
  public.delete_order(uuid), public.record_restock(uuid, int, int, date, uuid, text),
  public.adjust_stock(uuid, int, public.stock_reason, text), public.sync_order_effects(uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Product photos: a storage bucket. Photos are viewable by link (product images aren't secret);
-- only signed-in partners can upload, replace or delete them.
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "partners upload product photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-photos');
create policy "partners update product photos" on storage.objects for update to authenticated
  using (bucket_id = 'product-photos');
create policy "partners delete product photos" on storage.objects for delete to authenticated
  using (bucket_id = 'product-photos');
