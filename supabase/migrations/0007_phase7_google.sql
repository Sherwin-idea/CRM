-- Phase 7: Google account connections (Gmail + Google Calendar).
-- Run with: npm run db:migrate

-- ─────────────────────────────────────────────────────────────
-- One row per person who has connected their Google account.
-- The refresh token is the long-lived key Google gives the app. It is stored ENCRYPTED
-- (AES-256-GCM, key in the GOOGLE_TOKEN_KEY setting, which never touches the database),
-- and this table is closed to the browser entirely: only server code with the secret key
-- can read it. Disconnecting deletes the row and cancels the key at Google.
-- ─────────────────────────────────────────────────────────────
create table public.google_connections (
  profile_id        uuid primary key references public.profiles (id) on delete cascade,
  google_email      text not null,
  refresh_token_enc text not null,
  scopes            text not null,              -- space-separated, as granted by the person
  last_error        text,                       -- set when Google stops accepting the key
  connected_at      timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger google_connections_updated_at before update on public.google_connections
  for each row execute function public.set_updated_at();

alter table public.google_connections enable row level security;
-- No policies and no grants: signed-in browsers can't see or change this table at all.
revoke all on public.google_connections from anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- interactions.gmail_message_id already exists (Phase 1).
-- The same email can only be logged once per contact.
-- ─────────────────────────────────────────────────────────────
create unique index interactions_gmail_unique
  on public.interactions (contact_id, gmail_message_id)
  where gmail_message_id is not null;
