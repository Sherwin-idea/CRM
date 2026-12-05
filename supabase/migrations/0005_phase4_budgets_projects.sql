-- Phase 4: app settings (GST), projects with progress updates, monthly budgets.

-- ─────────────────────────────────────────────────────────────
-- App-wide settings: exactly one row (id = 1).
-- ─────────────────────────────────────────────────────────────
create table public.app_settings (
  id          int primary key default 1 check (id = 1),
  gst_enabled boolean not null default false,            -- turn on once registered for GST/HST
  gst_rate    numeric(5,2) not null default 5.00 check (gst_rate >= 0 and gst_rate < 30),
  updated_at  timestamptz not null default now()
);
insert into public.app_settings (id) values (1);
create trigger app_settings_updated_at before update on public.app_settings
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Projects (a product launch, a marketing campaign…). Tasks can belong to one.
-- ─────────────────────────────────────────────────────────────
create type public.project_status as enum ('planning', 'active', 'on_hold', 'completed', 'cancelled');

create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 1 and 120),
  description  text,
  status       public.project_status not null default 'planning',
  owner_id     uuid references public.profiles (id) on delete set null,
  start_date   date,
  due_date     date,
  budget_cents int check (budget_cents >= 0), -- planned spend; actual comes from ledger entries linked to it
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (due_date is null or start_date is null or due_date >= start_date)
);
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

create table public.project_updates (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 5000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index project_updates_project_idx on public.project_updates (project_id, created_at desc);

alter table public.tasks add column project_id uuid references public.projects (id) on delete set null;
create index tasks_project_idx on public.tasks (project_id);

alter table public.ledger_entries add column project_id uuid references public.projects (id) on delete set null;
create index ledger_entries_project_idx on public.ledger_entries (project_id);

-- ─────────────────────────────────────────────────────────────
-- Monthly budgets: planned amount per category per month.
-- ─────────────────────────────────────────────────────────────
create table public.budgets (
  id            uuid primary key default gen_random_uuid(),
  month         date not null check (extract(day from month) = 1), -- always the 1st of the month
  category_id   uuid not null references public.ledger_categories (id) on delete cascade,
  planned_cents int not null check (planned_cents >= 0),
  updated_at    timestamptz not null default now(),
  unique (month, category_id)
);
create trigger budgets_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Automatic entries (from orders and restocks) are managed by the app; people can only
-- add, edit and delete MANUAL entries. Enforced here so it holds no matter what screen is used.
-- ─────────────────────────────────────────────────────────────
create or replace function public.protect_automatic_ledger_entries()
returns trigger language plpgsql as $$
begin
  -- The automation functions run as the same user, so they mark themselves with a setting.
  if coalesce(current_setting('crm.automation', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  -- Removed because the order/restock it belongs to was deleted (a cascade): fine.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  if tg_op = 'INSERT' and new.source <> 'manual' then
    raise exception 'Only manual entries can be added by hand.';
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.source <> 'manual' then
    -- Allow linking an automatic entry to a project, nothing else.
    if tg_op = 'UPDATE' and (to_jsonb(new) - 'project_id' - 'updated_at') = (to_jsonb(old) - 'project_id' - 'updated_at') then
      return new;
    end if;
    raise exception 'This entry was created automatically from an order or restock. Change the order or restock instead.';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger ledger_entries_protect before insert or update or delete on public.ledger_entries
  for each row execute function public.protect_automatic_ledger_entries();

-- The automation functions mark their own changes so the protection above lets them through.
create or replace function public.sync_order_effects_marked(p_order_id uuid)
returns void language plpgsql as $$
begin
  perform set_config('crm.automation', 'on', true);
  perform public.sync_order_effects(p_order_id);
  perform set_config('crm.automation', '', true);
end;
$$;

-- Re-create the callers so they go through the marked version.
create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status)
returns void language plpgsql as $$
begin
  update public.orders set status = p_status where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  perform public.sync_order_effects_marked(p_order_id);
end;
$$;

create or replace function public.delete_order(p_order_id uuid)
returns void language plpgsql as $$
begin
  update public.orders set status = 'cancelled' where id = p_order_id;
  perform public.sync_order_effects_marked(p_order_id);
  perform set_config('crm.automation', 'on', true);
  delete from public.orders where id = p_order_id; -- cascades its (now none) ledger entries
  perform set_config('crm.automation', '', true);
end;
$$;

-- save_order ends with "perform public.sync_order_effects(v_id)"; wrap the whole function instead of
-- copying it: rename the original and call it from a marked wrapper.
alter function public.save_order(jsonb) rename to save_order_unmarked;
create or replace function public.save_order(p jsonb)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform set_config('crm.automation', 'on', true);
  v_id := public.save_order_unmarked(p);
  perform set_config('crm.automation', '', true);
  return v_id;
end;
$$;

alter function public.record_restock(uuid, int, int, date, uuid, text) rename to record_restock_unmarked;
create or replace function public.record_restock(
  p_product_id uuid, p_quantity int, p_unit_cost_cents int, p_restock_date date,
  p_supplier_id uuid default null, p_note text default null)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform set_config('crm.automation', 'on', true);
  v_id := public.record_restock_unmarked(p_product_id, p_quantity, p_unit_cost_cents, p_restock_date, p_supplier_id, p_note);
  perform set_config('crm.automation', '', true);
  return v_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Security
-- ─────────────────────────────────────────────────────────────
alter table public.app_settings    enable row level security;
alter table public.projects        enable row level security;
alter table public.project_updates enable row level security;
alter table public.budgets         enable row level security;

revoke all on public.app_settings, public.projects, public.project_updates, public.budgets from anon;
grant select, update on public.app_settings to authenticated;
grant select, insert, update, delete on public.projects, public.project_updates, public.budgets to authenticated;

create policy "partners read settings"   on public.app_settings for select to authenticated using (true);
create policy "partners update settings" on public.app_settings for update to authenticated using (true) with check (true);
create policy "partners manage projects" on public.projects for all to authenticated using (true) with check (true);
create policy "partners manage project_updates" on public.project_updates for all to authenticated using (true) with check (true);
create policy "partners manage budgets"  on public.budgets for all to authenticated using (true) with check (true);

revoke execute on function public.sync_order_effects_marked(uuid), public.save_order_unmarked(jsonb),
  public.record_restock_unmarked(uuid, int, int, date, uuid, text) from public, anon;
revoke execute on function public.save_order(jsonb), public.record_restock(uuid, int, int, date, uuid, text) from public, anon;
grant execute on function public.save_order(jsonb), public.record_restock(uuid, int, int, date, uuid, text),
  public.sync_order_effects_marked(uuid), public.save_order_unmarked(jsonb),
  public.record_restock_unmarked(uuid, int, int, date, uuid, text) to authenticated;
