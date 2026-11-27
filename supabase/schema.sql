-- Hydra database setup. Paste this whole file into Supabase → SQL Editor → Run.
-- Safe to run more than once.

-- ── Chats: one row per conversation, messages stored as JSON ──
create table if not exists public.chats (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null default 'New conversation',
  persona_id  text not null default 'hydra',
  messages    jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists chats_user_updated_idx on public.chats (user_id, updated_at desc);

-- ── Settings & usage stats: one row per user ──
create table if not exists public.user_settings (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings    jsonb not null default '{}'::jsonb,
  daily       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- ── Row Level Security: every user can only touch their own rows ──
alter table public.chats enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "own chats: select" on public.chats;
drop policy if exists "own chats: insert" on public.chats;
drop policy if exists "own chats: update" on public.chats;
drop policy if exists "own chats: delete" on public.chats;
create policy "own chats: select" on public.chats for select to authenticated using ((select auth.uid()) = user_id);
create policy "own chats: insert" on public.chats for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own chats: update" on public.chats for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own chats: delete" on public.chats for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "own settings: select" on public.user_settings;
drop policy if exists "own settings: insert" on public.user_settings;
drop policy if exists "own settings: update" on public.user_settings;
create policy "own settings: select" on public.user_settings for select to authenticated using ((select auth.uid()) = user_id);
create policy "own settings: insert" on public.user_settings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own settings: update" on public.user_settings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Only signed-in users get table access at all (guests stay on-device).
revoke all on public.chats, public.user_settings from anon;
grant select, insert, update, delete on public.chats to authenticated;
grant select, insert, update on public.user_settings to authenticated;
