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

-- ════════════════ v2: study packs + shared answers ════════════════

-- ── Study packs: one row per pack, synced across a user's devices ──
create table if not exists public.study_decks (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deck        jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists study_decks_user_idx on public.study_decks (user_id, updated_at desc);
alter table public.study_decks enable row level security;

drop policy if exists "own decks: select" on public.study_decks;
drop policy if exists "own decks: insert" on public.study_decks;
drop policy if exists "own decks: update" on public.study_decks;
drop policy if exists "own decks: delete" on public.study_decks;
create policy "own decks: select" on public.study_decks for select to authenticated using ((select auth.uid()) = user_id);
create policy "own decks: insert" on public.study_decks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own decks: update" on public.study_decks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own decks: delete" on public.study_decks for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.study_decks from anon;
grant select, insert, update, delete on public.study_decks to authenticated;

-- ── Shared answers: public, read-only snapshots anyone with the link can view ──
create table if not exists public.shared_answers (
  id          uuid primary key default gen_random_uuid(),
  question    text not null check (char_length(question) between 1 and 4000),
  answer      text not null check (char_length(answer) between 1 and 40000),
  persona     text not null default 'hydra' check (char_length(persona) <= 40),
  head        text check (char_length(head) <= 40),
  extra       jsonb not null default '{}'::jsonb check (pg_column_size(extra) < 20000),
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table public.shared_answers enable row level security;

drop policy if exists "shared: anyone can read" on public.shared_answers;
drop policy if exists "shared: anyone can create" on public.shared_answers;
drop policy if exists "shared: owner can delete" on public.shared_answers;
drop policy if exists "shared: owner can read" on public.shared_answers;
-- Guests can share too; signed-in shares are tied to the account that made them.
create policy "shared: anyone can create" on public.shared_answers for insert to anon, authenticated
  with check (created_by is null or created_by = (select auth.uid()));
create policy "shared: owner can read" on public.shared_answers for select to authenticated using (created_by = (select auth.uid()));
create policy "shared: owner can delete" on public.shared_answers for delete to authenticated using (created_by = (select auth.uid()));
revoke all on public.shared_answers from anon, authenticated;
grant insert on public.shared_answers to anon;
grant select, insert, delete on public.shared_answers to authenticated;

-- Nobody can list shares. A share is readable only by its exact (random) link id.
create or replace function public.get_shared_answer(share_id uuid)
returns table (id uuid, question text, answer text, persona text, head text, extra jsonb, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.question, s.answer, s.persona, s.head, s.extra, s.created_at
  from public.shared_answers s
  where s.id = share_id;
$$;
revoke all on function public.get_shared_answer(uuid) from public;
grant execute on function public.get_shared_answer(uuid) to anon, authenticated;

-- ════════════════ v3 (Hydra 2.0): Research Lab, Workspace and Canvas ════════════════

-- One row per research project, mission or document. Adds a table only; nothing above changes.
create table if not exists public.lab_items (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('research', 'mission', 'doc')),
  item        jsonb not null check (pg_column_size(item) < 2000000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists lab_items_user_idx on public.lab_items (user_id, updated_at desc);
alter table public.lab_items enable row level security;

drop policy if exists "own lab: select" on public.lab_items;
drop policy if exists "own lab: insert" on public.lab_items;
drop policy if exists "own lab: update" on public.lab_items;
drop policy if exists "own lab: delete" on public.lab_items;
create policy "own lab: select" on public.lab_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "own lab: insert" on public.lab_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own lab: update" on public.lab_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own lab: delete" on public.lab_items for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.lab_items from anon;
grant select, insert, update, delete on public.lab_items to authenticated;
