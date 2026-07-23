-- Split Screen MVP schema. Run this in the Supabase SQL editor for a fresh
-- project (Project → SQL Editor → New query → paste → Run).

create extension if not exists "pgcrypto";

create table if not exists decisions (
  id uuid primary key default gen_random_uuid(),
  token text unique not null,
  category text not null,
  location text not null,
  location_lat double precision,
  location_lng double precision,
  note text default '',
  deadline_at timestamptz not null,
  status text not null default 'open', -- open | negotiating | voting | decided | split
  options jsonb, -- null until negotiated
  winner_idx int,
  negotiate_count int not null default 0,
  excluded_place_ids jsonb not null default '[]',
  last_error text,
  created_at timestamptz not null default now()
);

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references decisions(id) on delete cascade,
  name text not null,
  budget text not null default 'medium',
  mood text default '',
  constraints text default '',
  vote_idx int, -- null until voted
  joined_at timestamptz not null default now()
);

create index if not exists idx_decisions_token on decisions(token);
create index if not exists idx_participants_decision_id on participants(decision_id);

-- Row Level Security: the anon key (shipped to the browser for Realtime
-- subscriptions and live reads) may only SELECT. All writes go through the
-- serverless API routes using the service-role key.
alter table decisions enable row level security;
alter table participants enable row level security;

drop policy if exists "decisions_anon_select" on decisions;
create policy "decisions_anon_select" on decisions for select using (true);

drop policy if exists "participants_anon_select" on participants;
create policy "participants_anon_select" on participants for select using (true);

-- Enable Realtime so participants see votes land live.
alter publication supabase_realtime add table decisions;
alter publication supabase_realtime add table participants;
