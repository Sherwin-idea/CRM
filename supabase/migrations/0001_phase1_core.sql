-- Phase 1: people (profiles), companies, contacts, interactions, login lockout.
-- Run with: npm run db:migrate   (applies each file in this folder once, in order)

-- ─────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────

-- Keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- Profiles: the two people who use the CRM.
-- Each row is tied 1:1 to a Supabase Auth login (auth.users).
-- Logins use a hidden placeholder email + a 6-digit passcode.
-- ─────────────────────────────────────────────────────────────
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  color        text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order   int  not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Companies
-- ─────────────────────────────────────────────────────────────
create table public.companies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 120),
  website    text,
  phone      text,
  notes      text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index companies_name_unique on public.companies (lower(name));
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Contacts
-- ─────────────────────────────────────────────────────────────
create type public.contact_type   as enum ('customer', 'supplier', 'partner', 'other');
create type public.contact_status as enum ('lead', 'customer', 'repeat_customer', 'inactive');

create table public.contacts (
  id          uuid primary key default gen_random_uuid(),
  first_name  text not null check (char_length(first_name) between 1 and 80),
  last_name   text,
  company_id  uuid references public.companies (id) on delete set null,
  role        text,
  -- Stored lowercase so matching store customers by email (Phase 6) never makes duplicates.
  email       text check (email = lower(email)),
  phone       text,
  tags        text[] not null default '{}',
  type        public.contact_type   not null default 'customer',
  source      text,
  status      public.contact_status not null default 'lead',
  owner_id    uuid references public.profiles (id) on delete set null,
  notes       text,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index contacts_email_unique on public.contacts (email) where email is not null;
create index contacts_company_idx on public.contacts (company_id);
create index contacts_owner_idx   on public.contacts (owner_id);
create index contacts_tags_idx    on public.contacts using gin (tags);
create trigger contacts_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Interactions: emails, calls, DMs, meetings, notes logged against a contact.
-- (Phase 3 adds deal_id so interactions can also belong to a deal.)
-- ─────────────────────────────────────────────────────────────
create type public.interaction_type as enum ('email', 'call', 'dm', 'meeting', 'note');

create table public.interactions (
  id               uuid primary key default gen_random_uuid(),
  contact_id       uuid not null references public.contacts (id) on delete cascade,
  type             public.interaction_type not null,
  occurred_at      timestamptz not null default now(),
  summary          text not null check (char_length(summary) between 1 and 5000),
  follow_up_date   date,
  follow_up_done   boolean not null default false,
  gmail_message_id text,  -- filled in by the Gmail integration (Phase 7)
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index interactions_contact_idx  on public.interactions (contact_id, occurred_at desc);
create index interactions_followup_idx on public.interactions (follow_up_date) where follow_up_done = false;
create trigger interactions_updated_at before update on public.interactions
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Login attempts: used to lock a login for 15 minutes after 5 wrong passcodes.
-- Only the server (secret key) can read or write this table.
-- ─────────────────────────────────────────────────────────────
create table public.login_attempts (
  id           bigint generated always as identity primary key,
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  succeeded    boolean not null,
  attempted_at timestamptz not null default now()
);
create index login_attempts_profile_idx on public.login_attempts (profile_id, attempted_at desc);

-- ─────────────────────────────────────────────────────────────
-- Security (Row Level Security)
-- Signed-in users (either partner) can read and edit all shared business data.
-- Signed-out visitors can read nothing.
-- ─────────────────────────────────────────────────────────────
alter table public.profiles       enable row level security;
alter table public.companies      enable row level security;
alter table public.contacts       enable row level security;
alter table public.interactions   enable row level security;
alter table public.login_attempts enable row level security;  -- no policies: server-only

revoke all on public.profiles, public.companies, public.contacts, public.interactions, public.login_attempts from anon;
revoke all on public.login_attempts from authenticated;

grant select, update            on public.profiles     to authenticated;
grant select, insert, update, delete on public.companies    to authenticated;
grant select, insert, update, delete on public.contacts     to authenticated;
grant select, insert, update, delete on public.interactions to authenticated;

create policy "partners read profiles"  on public.profiles for select to authenticated using (true);
create policy "edit own profile"        on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "partners manage companies"    on public.companies    for all to authenticated using (true) with check (true);
create policy "partners manage contacts"     on public.contacts     for all to authenticated using (true) with check (true);
create policy "partners manage interactions" on public.interactions for all to authenticated using (true) with check (true);
