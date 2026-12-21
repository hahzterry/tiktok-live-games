-- Run once in the Supabase SQL Editor. No browser access or user-wide grants.
create table if not exists public.lm_card_orders (
  id uuid primary key,
  lookup_hash text not null unique check (length(lookup_hash)=64),
  card_name text not null check (char_length(card_name) between 1 and 24),
  crew text not null check (crew in ('BOLT','ORBIT','WAVE')),
  finish text not null check (finish in ('standard','textured')),
  amount integer not null check (amount > 0),
  currency text not null default 'usd' check (currency='usd'),
  test_mode boolean not null default true,
  stripe_session_id text unique,
  payment_intent text unique,
  payment_state text not null default 'pending' check (payment_state in ('pending','paid','blocked')),
  serial text unique,
  tag_hash text unique check (tag_hash is null or length(tag_hash)=64),
  tag_state text not null default 'none' check (tag_state in ('none','prepared','active','revoked')),
  fulfillment text not null default 'awaiting' check (fulfillment in ('awaiting','printed','shipped')),
  created_at timestamptz not null default now(),
  activated_at timestamptz
);
alter table public.lm_card_orders enable row level security;
revoke all on public.lm_card_orders from anon, authenticated;
grant select,insert,update on public.lm_card_orders to service_role;
create index if not exists lm_card_pending_idx on public.lm_card_orders(payment_state,created_at);
