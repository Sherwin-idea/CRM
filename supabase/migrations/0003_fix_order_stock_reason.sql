-- Fix: stock movements created by order status changes need an explicit type.
-- (Same function as in 0002, with one line corrected.)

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
      values (r.product_id, r.diff, (case when r.diff < 0 then 'sale' else 'sale_reversal' end)::public.stock_reason,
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
