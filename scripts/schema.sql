-- Tables for the chat assistant. Run: npm run db:setup
-- Safe to run again: it only creates what is missing, so it never changes an existing table.

create table if not exists chats (
  id uuid primary key,
  started_at timestamptz not null default now(),
  ref text not null default '',
  country text not null default '',
  city text not null default ''
);

create table if not exists messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references chats (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  text text not null,
  created_at timestamptz not null default now(),
  model text,
  chunk_ids text[] not null default '{}',
  unanswered boolean not null default false
);

create index if not exists messages_chat_id on messages (chat_id);

-- chat_id is a plain value, because a visitor can send the form without chatting.
create table if not exists leads (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  phone text not null default '',
  company text not null default '',
  role text not null default '',
  message text not null default '',
  ref text not null default '',
  chat_id text not null default '',
  consented_at timestamptz not null default now(),
  alert_status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists usage (
  visitor_key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (visitor_key, window_start)
);
