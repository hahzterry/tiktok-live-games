-- Run in Supabase SQL editor. New isolated tables; does not alter original data.
create table if not exists lm_creators (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default 'Creator', verified_handle text unique,
 public_rank boolean not null default false, stripe_customer text unique,
 stripe_account text unique, plan text not null default 'free' check(plan in ('free','pro')),
 subscription_status text not null default 'none', paid_until timestamptz,
 agency_id uuid references lm_creators(id), role text not null default 'creator' check(role in ('creator','agency','enterprise','admin')),
 created_at timestamptz not null default now()
);
create table if not exists lm_sessions (
 id uuid primary key default gen_random_uuid(), creator_id uuid not null references lm_creators(id) on delete cascade,
 game text not null, handle text not null, room_id text, state text not null default 'pending' check(state in ('pending','live','ended','limit')),
 created_at timestamptz not null default now(), lease_until timestamptz
);
create unique index if not exists lm_one_session on lm_sessions(creator_id) where state in ('pending','live');
create table if not exists lm_usage (
 creator_id uuid not null references lm_creators(id) on delete cascade, minute timestamptz not null,
 primary key(creator_id,minute)
);
create table if not exists lm_events (
 seq bigint generated always as identity primary key, session_id uuid not null references lm_sessions(id) on delete cascade,
 creator_id uuid not null references lm_creators(id) on delete cascade,
 room_id text not null, event_id text not null, viewer_key text not null, kind text not null,
 coins integer not null default 0 check(coins>=0), payload jsonb not null, created_at timestamptz not null default now(),
 unique(room_id,event_id)
);
create index if not exists lm_events_session_seq on lm_events(session_id,seq);
create index if not exists lm_events_creator_time on lm_events(creator_id,created_at);
create table if not exists lm_billing_events (id text primary key, type text not null, created_at timestamptz default now());
create table if not exists lm_payments (
 id text primary key, creator_id uuid not null references lm_creators(id), amount integer not null,
 fee integer not null, currency text not null default 'usd', state text not null default 'pending',
 payment_intent text unique, created_at timestamptz default now()
);
create table if not exists lm_referrals (
 invoice_id text primary key, agency_id uuid not null references lm_creators(id),
 creator_id uuid not null references lm_creators(id), commission_cents integer not null check(commission_cents>=0),
 state text not null default 'pending', created_at timestamptz default now()
);
create table if not exists lm_campaigns (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references lm_creators(id),
 title text not null, brand text not null, status text not null default 'draft', created_at timestamptz default now()
);
create table if not exists lm_campaign_creators (
 campaign_id uuid not null references lm_campaigns(id) on delete cascade, creator_id uuid not null references lm_creators(id),
 primary key(campaign_id,creator_id)
);
create table if not exists lm_shop_orders (
 campaign_id uuid not null references lm_campaigns(id), provider_order_id text not null,
 creator_id uuid not null references lm_creators(id), net_cents integer not null check(net_cents>=0),
 currency text not null check(currency='usd'), observed_at timestamptz not null default now(),
 primary key(campaign_id,provider_order_id), foreign key(campaign_id,creator_id) references lm_campaign_creators(campaign_id,creator_id)
);
-- Block browser access; all operations use authenticated server routes with explicit ownership checks.
do $$ declare t text; begin
 foreach t in array array['lm_creators','lm_sessions','lm_usage','lm_events','lm_billing_events','lm_payments','lm_referrals','lm_campaigns','lm_campaign_creators','lm_shop_orders'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
grant usage,select on sequence lm_events_seq_seq to service_role;
-- Atomic quota lease, UTC calendar month. Each connected minute is counted once.
create or replace function lm_lease(p_session uuid,p_room text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s lm_sessions%rowtype; c lm_creators%rowtype; n integer; m timestamptz; month_start timestamptz; pro boolean;
begin
 select * into s from lm_sessions where id=p_session;
 if not found then raise exception 'session not found'; end if;
 perform pg_advisory_xact_lock(hashtextextended(s.creator_id::text,0));
 select * into s from lm_sessions where id=p_session for update;
 select * into c from lm_creators where id=s.creator_id;
 if s.state not in ('pending','live') or c.verified_handle is distinct from s.handle or
 (s.state='pending' and s.created_at<now()-interval '15 minutes') or (s.room_id is not null and s.room_id<>p_room) then
 return jsonb_build_object('allowed',false,'reason','session unavailable'); end if;
 m:=date_trunc('minute',now()); month_start:=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC';
 pro:=c.plan='pro' and c.subscription_status in ('active','trialing') and c.paid_until>now();
 select count(*) into n from lm_usage where creator_id=s.creator_id and minute>=month_start;
 if not pro and n>=300 and not exists(select 1 from lm_usage where creator_id=s.creator_id and minute=m) then
 update lm_sessions set state='limit',lease_until=now() where id=s.id;
 return jsonb_build_object('allowed',false,'reason','monthly free quota reached','minutes',n); end if;
 insert into lm_usage values(s.creator_id,m) on conflict do nothing;
 update lm_sessions set state='live',room_id=p_room,lease_until=least(now()+interval '35 seconds',m+interval '1 minute') where id=s.id;
 return jsonb_build_object('allowed',true,'minutes',(select count(*) from lm_usage where creator_id=s.creator_id and minute>=month_start),'lease_until',least(now()+interval '35 seconds',m+interval '1 minute'));
end $$;
create or replace function lm_ingest(p_session uuid,p_room text,p_event text,p_viewer text,p_kind text,p_coins integer,p_payload jsonb) returns boolean
language plpgsql security definer set search_path=public as $$
declare s lm_sessions%rowtype;
begin
 select * into s from lm_sessions where id=p_session for update;
 if not found or s.state<>'live' or s.room_id<>p_room or s.lease_until<=now() then return false; end if;
 insert into lm_events(session_id,creator_id,room_id,event_id,viewer_key,kind,coins,payload) values(s.id,s.creator_id,p_room,p_event,p_viewer,p_kind,p_coins,p_payload) on conflict(room_id,event_id) do nothing;
 return found;
end $$;
create or replace function lm_summary(p_creator uuid) returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object('minutes',(select count(*) from lm_usage where creator_id=p_creator and minute>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'),
 'gifts',count(*) filter(where kind='gift'),'coins',coalesce(sum(coins),0),'events',count(*),
 'audience',coalesce((select jsonb_agg(x) from (select left(viewer_key,10) viewer, sum(coins) coins,count(*) events from lm_events where creator_id=p_creator and created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC' group by viewer_key order by sum(coins) desc,count(*) desc limit 20)x),'[]'::jsonb))
 from lm_events where creator_id=p_creator and created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'
$$;
create or replace function lm_rank() returns table(display_name text,coins bigint,gifts bigint) language sql stable security definer set search_path=public as $$
 select c.display_name,coalesce(sum(e.coins),0),count(e.seq) filter(where e.kind='gift')
 from lm_creators c join lm_events e on e.creator_id=c.id
 where c.public_rank and e.created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'
 group by c.id,c.display_name order by 2 desc,3 desc limit 100
$$;
create or replace function lm_new_session(p_creator uuid,p_game text) returns jsonb language plpgsql security definer set search_path=public as $$
declare c lm_creators%rowtype; s lm_sessions%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_creator::text,0));
 select * into c from lm_creators where id=p_creator;
 if c.verified_handle is null then raise exception 'LIVE account approval required'; end if;
 update lm_sessions set state='ended',lease_until=now() where creator_id=p_creator and state in ('pending','live');
 insert into lm_sessions(creator_id,game,handle) values(p_creator,p_game,c.verified_handle) returning * into s;
 return to_jsonb(s);
end $$;
revoke all on function lm_lease(uuid,text),lm_ingest(uuid,text,text,text,text,integer,jsonb),lm_summary(uuid),lm_rank(),lm_new_session(uuid,text) from public,anon,authenticated;
grant execute on function lm_lease(uuid,text),lm_ingest(uuid,text,text,text,text,integer,jsonb),lm_summary(uuid),lm_rank(),lm_new_session(uuid,text) to service_role;

-- Pro-only reporting, gated in the authenticated API.
create or replace function lm_game_summary(p_creator uuid) returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (select s.game,count(distinct s.id) sessions,count(e.seq) events,count(e.seq) filter(where e.kind='gift') gifts,coalesce(sum(e.coins),0) coins from lm_sessions s left join lm_events e on e.session_id=s.id where s.creator_id=p_creator and s.created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC' group by s.game order by coins desc)x
$$;
revoke all on function lm_game_summary(uuid) from public,anon,authenticated;
grant execute on function lm_game_summary(uuid) to service_role;
