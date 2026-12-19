-- Little Space — Supabase Postgres + Storage + RLS Schema
-- Run this entire script once in your Supabase Dashboard -> SQL Editor.

-- 1. Private 2-person rooms
create table if not exists public.ls_rooms (
  room_id text primary key,
  auth_hash text not null,
  slot_a_claimed boolean not null default true,
  slot_b_claimed boolean not null default false,
  sealed boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. End-to-end encrypted messages (ciphertext only; server never sees plaintext or media keys)
create table if not exists public.ls_messages (
  id uuid primary key,
  room_id text not null references public.ls_rooms(room_id) on delete cascade,
  sender text not null check (sender in ('A', 'B')),
  msg_type text not null default 'text' check (msg_type in ('text', 'image', 'audio', 'call')),
  ciphertext text not null,
  status text not null default 'sent' check (status in ('sent', 'delivered', 'read')),
  created_at bigint not null,
  delivered_at bigint,
  read_at bigint
);

create index if not exists ls_messages_room_created_idx
  on public.ls_messages (room_id, created_at asc);

-- 3. Encrypted WebRTC call signaling queue (backup alongside Supabase Realtime Broadcast)
create table if not exists public.ls_call_signals (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.ls_rooms(room_id) on delete cascade,
  sender text not null check (sender in ('A', 'B')),
  signal_type text not null check (signal_type in ('offer', 'answer', 'ice', 'hangup', 'reject', 'busy')),
  ciphertext text not null,
  created_at bigint not null
);

create index if not exists ls_call_signals_room_created_idx
  on public.ls_call_signals (room_id, created_at asc);

-- 4. Optional Web Push subscriptions (no plaintext content is ever sent in push payloads)
create table if not exists public.ls_push_subscriptions (
  room_id text not null references public.ls_rooms(room_id) on delete cascade,
  role text not null check (role in ('A', 'B')),
  endpoint text not null,
  subscription jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (room_id, role, endpoint)
);

-- 5. Enable Row Level Security (server API routes use SUPABASE_SERVICE_ROLE_KEY after verifying room auth_hash)
alter table public.ls_rooms enable row level security;
alter table public.ls_messages enable row level security;
alter table public.ls_call_signals enable row level security;
alter table public.ls_push_subscriptions enable row level security;

-- Lock down direct anon access so strangers cannot read or write any room data.
-- All database & media operations are authenticated by room_id + HMAC authToken on the Next.js server.
drop policy if exists "deny_all_rooms" on public.ls_rooms;
create policy "deny_all_rooms" on public.ls_rooms for all using (false) with check (false);

drop policy if exists "deny_all_messages" on public.ls_messages;
create policy "deny_all_messages" on public.ls_messages for all using (false) with check (false);

drop policy if exists "deny_all_call_signals" on public.ls_call_signals;
create policy "deny_all_call_signals" on public.ls_call_signals for all using (false) with check (false);

drop policy if exists "deny_all_push_subscriptions" on public.ls_push_subscriptions;
create policy "deny_all_push_subscriptions" on public.ls_push_subscriptions for all using (false) with check (false);

-- 6. Private Storage Bucket for encrypted image blobs
insert into storage.buckets (id, name, public)
values ('little-space-media', 'little-space-media', false)
on conflict (id) do nothing;
