-- Phase 3: tasks, deals pipeline, calendar events; interactions can now belong to a deal.

-- ─────────────────────────────────────────────────────────────
-- Deals: wholesale, bulk orders, collaborations, retail partners.
-- (Regular customer purchases are Orders, not Deals.)
-- ─────────────────────────────────────────────────────────────
create type public.deal_stage as enum ('new', 'contacted', 'proposal', 'negotiation', 'won', 'lost');

create table public.deals (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 1 and 120),
  contact_id     uuid references public.contacts (id) on delete set null,
  value_cents    int not null default 0 check (value_cents >= 0),
  stage          public.deal_stage not null default 'new',
  owner_id       uuid references public.profiles (id) on delete set null,
  expected_close date,
  position       double precision not null default 0, -- order within its Kanban column
  closed_at      timestamptz,                            -- set automatically when won or lost
  notes          text,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index deals_stage_idx on public.deals (stage, position);
create index deals_contact_idx on public.deals (contact_id);
create trigger deals_updated_at before update on public.deals
  for each row execute function public.set_updated_at();

create or replace function public.set_deal_closed_at()
returns trigger language plpgsql as $$
begin
  if new.stage in ('won', 'lost') then
    if tg_op = 'INSERT' or old.stage not in ('won', 'lost') then new.closed_at := now(); end if;
  else
    new.closed_at := null;
  end if;
  return new;
end;
$$;
create trigger deals_closed_at before insert or update of stage on public.deals
  for each row execute function public.set_deal_closed_at();

-- ─────────────────────────────────────────────────────────────
-- Tasks
-- ─────────────────────────────────────────────────────────────
create type public.task_priority as enum ('low', 'medium', 'high');
create type public.task_status   as enum ('todo', 'in_progress', 'done');

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 200),
  description  text,
  assignee_id  uuid references public.profiles (id) on delete set null,
  contact_id   uuid references public.contacts (id) on delete set null,
  deal_id      uuid references public.deals (id) on delete set null,
  product_id   uuid references public.products (id) on delete set null,
  -- project_id arrives with Projects in Phase 4
  priority     public.task_priority not null default 'medium',
  status       public.task_status not null default 'todo',
  due_date     date,
  position     double precision not null default 0, -- order within its Kanban column
  completed_at timestamptz,                            -- set automatically when marked done
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index tasks_status_idx   on public.tasks (status, position);
create index tasks_due_idx      on public.tasks (due_date) where status <> 'done';
create index tasks_assignee_idx on public.tasks (assignee_id);
create index tasks_contact_idx  on public.tasks (contact_id);
create index tasks_deal_idx     on public.tasks (deal_id);
create index tasks_product_idx  on public.tasks (product_id);
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

create or replace function public.set_task_completed_at()
returns trigger language plpgsql as $$
begin
  if new.status = 'done' then
    if tg_op = 'INSERT' or old.status <> 'done' then new.completed_at := now(); end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger tasks_completed_at before insert or update of status on public.tasks
  for each row execute function public.set_task_completed_at();

-- ─────────────────────────────────────────────────────────────
-- Calendar events (product launches, markets, meetings…).
-- Task deadlines, follow-ups and deal close dates are shown on the calendar automatically;
-- they are NOT copied in here.
-- ─────────────────────────────────────────────────────────────
create type public.event_kind as enum ('event', 'launch', 'meeting', 'market', 'other');

create table public.events (
  id              uuid primary key default gen_random_uuid(),
  title           text not null check (char_length(title) between 1 and 200),
  description     text,
  kind            public.event_kind not null default 'event',
  all_day         boolean not null default false,
  starts_at       timestamptz not null,
  ends_at         timestamptz,
  location        text,
  contact_id      uuid references public.contacts (id) on delete set null,
  deal_id         uuid references public.deals (id) on delete set null,
  product_id      uuid references public.products (id) on delete set null,
  google_event_id text, -- filled in by Google Calendar sync (Phase 7)
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_starts_idx on public.events (starts_at);
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Interactions can belong to a contact, a deal, or both.
-- ─────────────────────────────────────────────────────────────
alter table public.interactions add column deal_id uuid references public.deals (id) on delete cascade;
alter table public.interactions alter column contact_id drop not null;
alter table public.interactions add constraint interactions_has_owner
  check (contact_id is not null or deal_id is not null);
create index interactions_deal_idx on public.interactions (deal_id, occurred_at desc);

-- ─────────────────────────────────────────────────────────────
-- Security
-- ─────────────────────────────────────────────────────────────
alter table public.deals  enable row level security;
alter table public.tasks  enable row level security;
alter table public.events enable row level security;

revoke all on public.deals, public.tasks, public.events from anon;
grant select, insert, update, delete on public.deals, public.tasks, public.events to authenticated;

create policy "partners manage deals"  on public.deals  for all to authenticated using (true) with check (true);
create policy "partners manage tasks"  on public.tasks  for all to authenticated using (true) with check (true);
create policy "partners manage events" on public.events for all to authenticated using (true) with check (true);
