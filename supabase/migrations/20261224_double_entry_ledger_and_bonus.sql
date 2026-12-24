-- Migration: Double-entry ledger, canonical profit accounting, server-anchored timers,
-- and one-time 30-minute 15% first-time login bonus for Funding AI.
-- Target: Supabase Postgres 15+ (project ref: qpfmlwcnwkwdjlluymqx)

-- ============================================================================
-- 1. Extend public.profiles with first-login bonus tracking columns
-- ============================================================================
alter table public.profiles
  add column if not exists first_login_at timestamptz,
  add column if not exists bonus_offer_seen_at timestamptz,
  add column if not exists bonus_expires_at timestamptz,
  add column if not exists first_login_bonus_claimed_at timestamptz;

-- Ensure handle_new_user trigger syncs full_name cleanly from raw_user_meta_data
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120), ''),
    coalesce(new.email, '')
  )
  on conflict (id) do update
    set full_name = case
          when excluded.full_name <> '' then excluded.full_name
          else public.profiles.full_name
        end,
        email = case
          when excluded.email <> '' then excluded.email
          else public.profiles.email
        end,
        updated_at = now();

  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

-- Helper to verify email confirmation inside privileged RPCs
create or replace function private.assert_verified_user()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_confirmed timestamptz;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select email_confirmed_at into v_confirmed
  from auth.users
  where id = v_uid;

  if v_confirmed is null then
    raise exception 'Email verification required before accessing trading actions';
  end if;

  return v_uid;
end;
$$;

revoke all on function private.assert_verified_user() from public, anon, authenticated;

-- ============================================================================
-- 2. Canonical wallets & immutable double-entry ledger tables
-- ============================================================================
create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  principal_balance numeric(14,2) not null default 0 check (principal_balance >= 0),
  realized_profit_balance numeric(14,2) not null default 0 check (realized_profit_balance >= 0),
  bonus_balance numeric(14,2) not null default 0 check (bonus_balance >= 0),
  active_plan_id text check (active_plan_id is null or active_plan_id in ('core', 'prime', 'private', 'elite', 'sovereign')),
  confirmed_deposits_count integer not null default 0 check (confirmed_deposits_count >= 0),
  completed_sessions_count integer not null default 0 check (completed_sessions_count >= 0),
  sessions_used_today integer not null default 0 check (sessions_used_today >= 0),
  last_session_day date,
  cooldown_end_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists wallets_set_updated_at on public.wallets;
create trigger wallets_set_updated_at
  before update on public.wallets
  for each row execute function private.set_updated_at();

-- Backfill wallets for any existing auth users
insert into public.wallets (user_id)
select id from auth.users
on conflict (user_id) do nothing;

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_type text not null check (
    entry_type in (
      'deposit',
      'bonus',
      'session_profit',
      'session_loss',
      'withdraw_profit',
      'withdraw_principal'
    )
  ),
  bucket text not null check (bucket in ('principal', 'realized_profit', 'bonus')),
  direction text not null check (direction in ('credit', 'debit')),
  amount numeric(14,2) not null check (amount > 0),
  signed_amount numeric(14,2) not null,
  balance_after_principal numeric(14,2) not null,
  balance_after_profit numeric(14,2) not null,
  balance_after_bonus numeric(14,2) not null,
  reference_type text check (reference_type is null or reference_type in ('deposit_request', 'withdrawal_request', 'bot_session', 'first_login_bonus')),
  reference_id text,
  idempotency_key text unique,
  note text not null default '' check (char_length(note) <= 240),
  created_at timestamptz not null default now()
);

create index if not exists ledger_entries_user_created_idx
  on public.ledger_entries (user_id, created_at desc);
create index if not exists ledger_entries_type_idx
  on public.ledger_entries (user_id, entry_type);

-- Ensure bot_sessions has session_end_at & remaining_sec for server-anchored timing
alter table public.bot_sessions
  add column if not exists session_end_at timestamptz,
  add column if not exists remaining_sec integer check (remaining_sec is null or remaining_sec >= 0),
  add column if not exists series_json jsonb not null default '[]'::jsonb;

create unique index if not exists bot_sessions_user_client_key_idx
  on public.bot_sessions (user_id, client_session_key)
  where user_id is not null;

-- ============================================================================
-- 3. Strict RLS & Minimal Grants (No client-side direct balance mutations)
-- ============================================================================
alter table public.wallets enable row level security;
alter table public.ledger_entries enable row level security;

revoke all on table public.wallets from anon, authenticated;
revoke all on table public.ledger_entries from anon, authenticated;

-- Users can only READ their own wallet and ledger rows; all mutations go through RPCs
grant select on table public.wallets to authenticated;
grant select on table public.ledger_entries to authenticated;

drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own"
  on public.wallets for select
  to authenticated
  using ( (select auth.uid()) = user_id );

drop policy if exists "ledger_entries_select_own" on public.ledger_entries;
create policy "ledger_entries_select_own"
  on public.ledger_entries for select
  to authenticated
  using ( (select auth.uid()) = user_id );

-- Remove anonymous write access on financial tables going forward (inquiries stay open)
drop policy if exists "deposit_requests_insert_anon" on public.deposit_requests;
drop policy if exists "withdrawal_requests_insert_anon" on public.withdrawal_requests;
drop policy if exists "bot_sessions_insert_anon" on public.bot_sessions;

revoke insert on table public.deposit_requests from anon;
revoke insert on table public.withdrawal_requests from anon;
revoke insert on table public.bot_sessions from anon;

-- Keep inquiries open for both guests and signed-in users
grant insert on table public.inquiries to anon, authenticated;
grant select on table public.inquiries to authenticated;

-- ============================================================================
-- 4. Helper: map principal balance to tier
-- ============================================================================
create or replace function private.plan_for_amount(p_amount numeric)
returns table(plan_id text, plan_name text, session_minutes integer, pause_hours integer, profit_fee_pct numeric, max_sessions integer)
language sql
immutable
set search_path = ''
as $$
  select
    case
      when p_amount >= 10000 then 'sovereign'
      when p_amount >= 2500  then 'elite'
      when p_amount >= 1000  then 'private'
      when p_amount >= 500   then 'prime'
      when p_amount >= 100   then 'core'
      else null
    end,
    case
      when p_amount >= 10000 then 'Sovereign'
      when p_amount >= 2500  then 'Elite'
      when p_amount >= 1000  then 'Private'
      when p_amount >= 500   then 'Prime'
      when p_amount >= 100   then 'Core'
      else null
    end,
    case
      when p_amount >= 10000 then 40
      when p_amount >= 2500  then 35
      when p_amount >= 1000  then 30
      when p_amount >= 500   then 25
      when p_amount >= 100   then 20
      else 0
    end,
    case
      when p_amount >= 10000 then 1
      when p_amount >= 2500  then 4
      when p_amount >= 1000  then 7
      when p_amount >= 500   then 11
      when p_amount >= 100   then 11
      else 0
    end,
    case
      when p_amount >= 10000 then 0::numeric
      when p_amount >= 2500  then 3::numeric
      when p_amount >= 1000  then 5::numeric
      when p_amount >= 500   then 7::numeric
      when p_amount >= 100   then 10::numeric
      else 0::numeric
    end,
    case
      when p_amount >= 10000 then 12
      when p_amount >= 2500  then 5
      when p_amount >= 1000  then 3
      when p_amount >= 500   then 2
      when p_amount >= 100   then 2
      else 0
    end;
$$;

revoke all on function private.plan_for_amount(numeric) from public, anon, authenticated;

-- ============================================================================
-- 5. RPC: get_wallet_snapshot() — single source of truth for UI
-- ============================================================================
create or replace function public.get_wallet_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_verified_user();
  v_wallet public.wallets%rowtype;
  v_profile public.profiles%rowtype;
  v_active_session jsonb;
  v_ledger jsonb;
  v_transactions jsonb;
  v_last_completed jsonb;
  v_unrealized numeric(14,2) := 0;
  v_has_started boolean := false;
begin
  insert into public.wallets (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_wallet from public.wallets where user_id = v_uid;
  select * into v_profile from public.profiles where id = v_uid;

  -- Release expired cooldown cleanly
  if v_wallet.cooldown_end_at is not null and v_wallet.cooldown_end_at <= now() then
    update public.wallets
    set cooldown_end_at = null, updated_at = now()
    where user_id = v_uid
    returning * into v_wallet;
  end if;

  -- Fetch active (running or paused) session
  select jsonb_build_object(
    'id', bs.id,
    'client_session_key', bs.client_session_key,
    'plan_id', bs.plan_id,
    'plan_name', bs.plan_name,
    'principal_usd', bs.principal_usd,
    'duration_sec', bs.duration_sec,
    'gross_pnl', bs.gross_pnl,
    'profit_fee_pct', bs.profit_fee_pct,
    'fee_usd', bs.fee_usd,
    'net_pnl', bs.net_pnl,
    'total_fills', bs.total_fills,
    'status', bs.status,
    'started_at', bs.started_at,
    'session_end_at', bs.session_end_at,
    'remaining_sec', bs.remaining_sec,
    'series_json', bs.series_json
  ), bs.net_pnl
  into v_active_session, v_unrealized
  from public.bot_sessions bs
  where bs.user_id = v_uid
    and bs.status in ('running', 'paused')
  order by bs.started_at desc
  limit 1;

  v_unrealized := coalesce(v_unrealized, 0);

  -- Latest completed session snapshot for chart display
  select jsonb_build_object(
    'id', bs.id,
    'plan_id', bs.plan_id,
    'plan_name', bs.plan_name,
    'gross_pnl', bs.gross_pnl,
    'profit_fee_pct', bs.profit_fee_pct,
    'fee_usd', bs.fee_usd,
    'net_pnl', bs.net_pnl,
    'total_fills', bs.total_fills,
    'duration_sec', bs.duration_sec,
    'ended_at', bs.ended_at,
    'series_json', bs.series_json
  )
  into v_last_completed
  from public.bot_sessions bs
  where bs.user_id = v_uid
    and bs.status = 'completed'
  order by bs.ended_at desc nulls last
  limit 1;

  select coalesce(jsonb_agg(row_to_json(le_sub)), '[]'::jsonb)
  into v_ledger
  from (
    select id, entry_type, bucket, direction, amount, signed_amount,
           balance_after_principal, balance_after_profit, balance_after_bonus,
           reference_type, reference_id, note, created_at
    from public.ledger_entries
    where user_id = v_uid
    order by created_at desc
    limit 40
  ) le_sub;

  v_has_started := (
    v_wallet.confirmed_deposits_count > 0
    or v_wallet.completed_sessions_count > 0
    or v_active_session is not null
  );

  return jsonb_build_object(
    'server_now', now(),
    'principal_balance', v_wallet.principal_balance,
    'realized_profit_balance', v_wallet.realized_profit_balance,
    'bonus_balance', v_wallet.bonus_balance,
    'active_session_unrealized_pnl', v_unrealized,
    'total_equity', v_wallet.principal_balance + v_wallet.realized_profit_balance + v_wallet.bonus_balance + v_unrealized,
    'available_to_withdraw', v_wallet.principal_balance + v_wallet.realized_profit_balance,
    'active_plan_id', v_wallet.active_plan_id,
    'confirmed_deposits_count', v_wallet.confirmed_deposits_count,
    'completed_sessions_count', v_wallet.completed_sessions_count,
    'sessions_used_today', case when v_wallet.last_session_day = current_date then v_wallet.sessions_used_today else 0 end,
    'cooldown_end_at', v_wallet.cooldown_end_at,
    'has_started_or_deposited', v_has_started,
    'active_session', v_active_session,
    'last_completed_session', v_last_completed,
    'ledger_entries', v_ledger,
    'bonus', jsonb_build_object(
      'first_login_at', v_profile.first_login_at,
      'bonus_offer_seen_at', v_profile.bonus_offer_seen_at,
      'bonus_expires_at', v_profile.bonus_expires_at,
      'first_login_bonus_claimed_at', v_profile.first_login_bonus_claimed_at
    )
  );
end;
$$;

revoke all on function public.get_wallet_snapshot() from public, anon;
grant execute on function public.get_wallet_snapshot() to authenticated;

-- ============================================================================
-- 6. RPC: init_first_login_bonus() — triggers ONCE per verified user (30 min)
-- ============================================================================
create or replace function public.init_first_login_bonus()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_verified_user();
  v_profile public.profiles%rowtype;
begin
  select * into v_profile from public.profiles where id = v_uid for update;

  if not found then
    insert into public.profiles (id, email, full_name)
    select id, coalesce(email, ''), coalesce(left(trim(coalesce(raw_user_meta_data ->> 'full_name', '')), 120), '')
    from auth.users where id = v_uid
    returning * into v_profile;
  end if;

  -- Strictly trigger once: only when both claimed and seen timestamps are NULL
  if v_profile.first_login_bonus_claimed_at is null
     and v_profile.bonus_offer_seen_at is null then
    update public.profiles
    set first_login_at = now(),
        bonus_offer_seen_at = now(),
        bonus_expires_at = now() + interval '30 minutes',
        updated_at = now()
    where id = v_uid
    returning * into v_profile;
  end if;

  return jsonb_build_object(
    'server_now', now(),
    'first_login_at', v_profile.first_login_at,
    'bonus_offer_seen_at', v_profile.bonus_offer_seen_at,
    'bonus_expires_at', v_profile.bonus_expires_at,
    'first_login_bonus_claimed_at', v_profile.first_login_bonus_claimed_at
  );
end;
$$;

revoke all on function public.init_first_login_bonus() from public, anon;
grant execute on function public.init_first_login_bonus() to authenticated;

-- ============================================================================
-- 7. RPC: record_deposit_with_bonus(...) — atomic deposit + optional 15% bonus + auto-start
-- ============================================================================
create or replace function public.record_deposit_with_bonus(
  p_amount_usd numeric,
  p_asset text,
  p_network text,
  p_network_label text,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_verified_user();
  v_amount numeric(14,2) := round(p_amount_usd, 2);
  v_wallet public.wallets%rowtype;
  v_profile public.profiles%rowtype;
  v_dep_id uuid;
  v_bonus_amount numeric(14,2) := 0;
  v_plan record;
  v_active_exists boolean := false;
  v_session_key text;
  v_duration_sec integer;
  v_end_at timestamptz;
  v_sessions_today integer;
begin
  if v_amount is null or v_amount < 100 or v_amount > 10000000 then
    raise exception 'Minimum deposit is $100.00 USD equivalent';
  end if;

  insert into public.wallets (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_wallet from public.wallets where user_id = v_uid for update;
  select * into v_profile from public.profiles where id = v_uid for update;

  select * into v_plan from private.plan_for_amount(v_wallet.principal_balance + v_amount);

  insert into public.deposit_requests (
    user_id, email, amount_usd, plan_id, plan_name, asset, network, network_label, status
  )
  values (
    v_uid,
    coalesce(nullif(lower(trim(p_email)), ''), v_profile.email),
    v_amount,
    v_plan.plan_id,
    v_plan.plan_name,
    left(trim(p_asset), 16),
    left(trim(p_network), 32),
    left(trim(p_network_label), 64),
    'confirmed'
  )
  returning id into v_dep_id;

  -- Update principal atomically
  update public.wallets
  set principal_balance = principal_balance + v_amount,
      active_plan_id = v_plan.plan_id,
      confirmed_deposits_count = confirmed_deposits_count + 1,
      updated_at = now()
  where user_id = v_uid
  returning * into v_wallet;

  -- Double-entry deposit ledger row
  insert into public.ledger_entries (
    user_id, entry_type, bucket, direction, amount, signed_amount,
    balance_after_principal, balance_after_profit, balance_after_bonus,
    reference_type, reference_id, idempotency_key, note
  )
  values (
    v_uid, 'deposit', 'principal', 'credit', v_amount, v_amount,
    v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
    'deposit_request', v_dep_id::text, 'dep:' || v_dep_id::text,
    'Crypto deposit via ' || left(trim(p_network_label), 64) || ' (' || v_plan.plan_name || ')'
  );

  -- One-time 30-minute 15% first-time login bonus check
  if v_profile.first_login_bonus_claimed_at is null
     and v_profile.bonus_expires_at is not null
     and now() <= v_profile.bonus_expires_at then
    v_bonus_amount := round(v_amount * 0.15, 2);

    update public.profiles
    set first_login_bonus_claimed_at = now(), updated_at = now()
    where id = v_uid;

    update public.wallets
    set bonus_balance = bonus_balance + v_bonus_amount, updated_at = now()
    where user_id = v_uid
    returning * into v_wallet;

    insert into public.ledger_entries (
      user_id, entry_type, bucket, direction, amount, signed_amount,
      balance_after_principal, balance_after_profit, balance_after_bonus,
      reference_type, reference_id, idempotency_key, note
    )
    values (
      v_uid, 'bonus', 'bonus', 'credit', v_bonus_amount, v_bonus_amount,
      v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
      'first_login_bonus', v_dep_id::text, 'bonus:first_login:' || v_uid::text,
      '15% first-login deposit bonus on $' || v_amount::text
    );
  end if;

  -- Auto-start session if idle and not in active cooldown
  select exists (
    select 1 from public.bot_sessions
    where user_id = v_uid and status in ('running', 'paused')
  ) into v_active_exists;

  if not v_active_exists and (v_wallet.cooldown_end_at is null or v_wallet.cooldown_end_at <= now()) then
    v_duration_sec := v_plan.session_minutes * 60;
    v_end_at := now() + make_interval(secs => v_duration_sec);
    v_session_key := 'sess-' || extract(epoch from now())::bigint::text || '-' || floor(random() * 9000 + 1000)::int::text;
    v_sessions_today := case when v_wallet.last_session_day = current_date then v_wallet.sessions_used_today + 1 else 1 end;

    insert into public.bot_sessions (
      user_id, client_session_key, plan_id, plan_name, principal_usd,
      duration_sec, profit_fee_pct, status, session_end_at, remaining_sec
    )
    values (
      v_uid, v_session_key, v_plan.plan_id, v_plan.plan_name, v_wallet.principal_balance,
      v_duration_sec, v_plan.profit_fee_pct, 'running', v_end_at, v_duration_sec
    );

    update public.wallets
    set sessions_used_today = v_sessions_today,
        last_session_day = current_date,
        cooldown_end_at = null,
        updated_at = now()
    where user_id = v_uid;
  end if;

  return jsonb_build_object(
    'deposit_id', v_dep_id,
    'bonus_credited', v_bonus_amount,
    'auto_started', not v_active_exists,
    'snapshot', public.get_wallet_snapshot()
  );
end;
$$;

revoke all on function public.record_deposit_with_bonus(numeric, text, text, text, text) from public, anon;
grant execute on function public.record_deposit_with_bonus(numeric, text, text, text, text) to authenticated;

-- ============================================================================
-- 8. RPCs: start_bot_session / pause_bot_session / resume_bot_session / complete_bot_session
-- ============================================================================
create or replace function public.start_bot_session()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_verified_user();
  v_wallet public.wallets%rowtype;
  v_plan record;
  v_active_exists boolean;
  v_sessions_today integer;
  v_duration_sec integer;
  v_session_key text;
begin
  select * into v_wallet from public.wallets where user_id = v_uid for update;
  if not found or v_wallet.principal_balance < 100 then
    raise exception 'Deposit at least $100 to unlock a plan before starting a session';
  end if;

  select exists (
    select 1 from public.bot_sessions where user_id = v_uid and status in ('running', 'paused')
  ) into v_active_exists;

  if v_active_exists then
    return public.get_wallet_snapshot();
  end if;

  if v_wallet.cooldown_end_at is not null and v_wallet.cooldown_end_at > now() then
    raise exception 'Cooldown is locked in real time until %', v_wallet.cooldown_end_at;
  end if;

  select * into v_plan from private.plan_for_amount(v_wallet.principal_balance);
  v_sessions_today := case when v_wallet.last_session_day = current_date then v_wallet.sessions_used_today else 0 end;

  if v_sessions_today >= v_plan.max_sessions then
    raise exception 'Daily session limit reached (%/%).', v_sessions_today, v_plan.max_sessions;
  end if;

  v_duration_sec := v_plan.session_minutes * 60;
  v_session_key := 'sess-' || extract(epoch from now())::bigint::text || '-' || floor(random() * 9000 + 1000)::int::text;

  insert into public.bot_sessions (
    user_id, client_session_key, plan_id, plan_name, principal_usd,
    duration_sec, profit_fee_pct, status, session_end_at, remaining_sec
  )
  values (
    v_uid, v_session_key, v_plan.plan_id, v_plan.plan_name, v_wallet.principal_balance,
    v_duration_sec, v_plan.profit_fee_pct, 'running',
    now() + make_interval(secs => v_duration_sec), v_duration_sec
  );

  update public.wallets
  set sessions_used_today = v_sessions_today + 1,
      last_session_day = current_date,
      cooldown_end_at = null,
      updated_at = now()
  where user_id = v_uid;

  return public.get_wallet_snapshot();
end;
$$;

revoke all on function public.start_bot_session() from public, anon;
grant execute on function public.start_bot_session() to authenticated;

create or replace function public.pause_bot_session(
  p_client_session_key text,
  p_gross_pnl numeric,
  p_total_fills integer,
  p_series_json jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_verified_user();
  v_session public.bot_sessions%rowtype;
  v_rem integer;
  v_gross numeric(14,2) := round(coalesce(p_gross_pnl, 0), 2);
  v_fee numeric(14,2);
  v_net numeric(14,2);
begin
  select * into v_session
  from public.bot_sessions
  where user_id = v_uid and client_session_key = p_client_session_key and status = 'running'
  for update;

  if not found then
    return public.get_wallet_snapshot();
  end if;

  v_rem := greatest(1, ceil(extract(epoch from (coalesce(v_session.session_end_at, now()) - now())))::int);
  v_fee := case when v_gross > 0 then round(v_gross * v_session.profit_fee_pct / 100.0, 2) else 0 end;
  v_net := round(v_gross - v_fee, 2);

  update public.bot_sessions
  set status = 'paused',
      session_end_at = null,
      remaining_sec = v_rem,
      gross_pnl = v_gross,
      fee_usd = v_fee,
      net_pnl = v_net,
      total_fills = greatest(0, coalesce(p_total_fills, v_session.total_fills)),
      series_json = coalesce(p_series_json, v_session.series_json),
      updated_at = now()
  where id = v_session.id;

  return public.get_wallet_snapshot();
end;
$$;

revoke all on function public.pause_bot_session(text, numeric, integer, jsonb) from public, anon;
grant execute on function public.pause_bot_session(text, numeric, integer, jsonb) to authenticated;

create or replace function public.resume_bot_session(p_client_session_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_verified_user();
  v_session public.bot_sessions%rowtype;
  v_rem integer;
begin
  select * into v_session
  from public.bot_sessions
  where user_id = v_uid and client_session_key = p_client_session_key and status = 'paused'
  for update;

  if not found then
    return public.get_wallet_snapshot();
  end if;

  v_rem := greatest(1, coalesce(v_session.remaining_sec, 60));

  update public.bot_sessions
  set status = 'running',
      session_end_at = now() + make_interval(secs => v_rem),
      remaining_sec = v_rem,
      updated_at = now()
  where id = v_session.id;

  return public.get_wallet_snapshot();
end;
$$;

revoke all on function public.resume_bot_session(text) from public, anon;
grant execute on function public.resume_bot_session(text) to authenticated;

create or replace function public.complete_bot_session(
  p_client_session_key text,
  p_gross_pnl numeric,
  p_total_fills integer,
  p_series_json jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_verified_user();
  v_session public.bot_sessions%rowtype;
  v_wallet public.wallets%rowtype;
  v_plan record;
  v_gross numeric(14,2) := round(coalesce(p_gross_pnl, 0), 2);
  v_fee numeric(14,2);
  v_net numeric(14,2);
  v_new_profit numeric(14,2);
  v_new_principal numeric(14,2);
  v_abs_loss numeric(14,2);
  v_profit_loss numeric(14,2);
  v_principal_loss numeric(14,2);
begin
  select * into v_wallet from public.wallets where user_id = v_uid for update;
  select * into v_session
  from public.bot_sessions
  where user_id = v_uid and client_session_key = p_client_session_key
  for update;

  if not found then
    raise exception 'Bot session not found';
  end if;

  -- Idempotent: if already completed, return canonical snapshot without double-crediting
  if v_session.status = 'completed' then
    return public.get_wallet_snapshot();
  end if;

  -- Only allow completion once the real-time epoch timer has expired
  if v_session.session_end_at is not null and v_session.session_end_at > now() + interval '2 seconds' then
    raise exception 'Session timer has not completed yet';
  end if;

  select * into v_plan from private.plan_for_amount(v_wallet.principal_balance);
  v_fee := case when v_gross > 0 then round(v_gross * v_session.profit_fee_pct / 100.0, 2) else 0 end;
  v_net := round(v_gross - v_fee, 2);

  update public.bot_sessions
  set status = 'completed',
      session_end_at = null,
      remaining_sec = 0,
      gross_pnl = v_gross,
      fee_usd = v_fee,
      net_pnl = v_net,
      total_fills = greatest(0, coalesce(p_total_fills, v_session.total_fills)),
      series_json = coalesce(p_series_json, v_session.series_json),
      ended_at = now(),
      updated_at = now()
  where id = v_session.id;

  v_new_profit := v_wallet.realized_profit_balance;
  v_new_principal := v_wallet.principal_balance;

  if v_net > 0 then
    v_new_profit := v_wallet.realized_profit_balance + v_net;

    update public.wallets
    set realized_profit_balance = v_new_profit,
        completed_sessions_count = completed_sessions_count + 1,
        cooldown_end_at = now() + make_interval(hours => coalesce(v_plan.pause_hours, 11)),
        updated_at = now()
    where user_id = v_uid
    returning * into v_wallet;

    insert into public.ledger_entries (
      user_id, entry_type, bucket, direction, amount, signed_amount,
      balance_after_principal, balance_after_profit, balance_after_bonus,
      reference_type, reference_id, idempotency_key, note
    )
    values (
      v_uid, 'session_profit', 'realized_profit', 'credit', v_net, v_net,
      v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
      'bot_session', v_session.id::text, 'sess_settle:' || v_session.id::text,
      v_session.plan_name || ' session net profit after ' || v_session.profit_fee_pct || '% fee'
    );
  elsif v_net < 0 then
    v_abs_loss := abs(v_net);
    v_profit_loss := least(v_abs_loss, v_wallet.realized_profit_balance);
    v_principal_loss := least(v_abs_loss - v_profit_loss, v_wallet.principal_balance);
    v_new_profit := v_wallet.realized_profit_balance - v_profit_loss;
    v_new_principal := v_wallet.principal_balance - v_principal_loss;

    update public.wallets
    set realized_profit_balance = v_new_profit,
        principal_balance = v_new_principal,
        completed_sessions_count = completed_sessions_count + 1,
        cooldown_end_at = now() + make_interval(hours => coalesce(v_plan.pause_hours, 11)),
        updated_at = now()
    where user_id = v_uid
    returning * into v_wallet;

    if v_profit_loss > 0 then
      insert into public.ledger_entries (
        user_id, entry_type, bucket, direction, amount, signed_amount,
        balance_after_principal, balance_after_profit, balance_after_bonus,
        reference_type, reference_id, idempotency_key, note
      )
      values (
        v_uid, 'session_loss', 'realized_profit', 'debit', v_profit_loss, -v_profit_loss,
        v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
        'bot_session', v_session.id::text, 'sess_loss_p:' || v_session.id::text,
        v_session.plan_name || ' session loss (from realized profit)'
      );
    end if;

    if v_principal_loss > 0 then
      insert into public.ledger_entries (
        user_id, entry_type, bucket, direction, amount, signed_amount,
        balance_after_principal, balance_after_profit, balance_after_bonus,
        reference_type, reference_id, idempotency_key, note
      )
      values (
        v_uid, 'session_loss', 'principal', 'debit', v_principal_loss, -v_principal_loss,
        v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
        'bot_session', v_session.id::text, 'sess_loss_c:' || v_session.id::text,
        v_session.plan_name || ' session loss (from principal)'
      );
    end if;
  else
    update public.wallets
    set completed_sessions_count = completed_sessions_count + 1,
        cooldown_end_at = now() + make_interval(hours => coalesce(v_plan.pause_hours, 11)),
        updated_at = now()
    where user_id = v_uid;
  end if;

  return public.get_wallet_snapshot();
end;
$$;

revoke all on function public.complete_bot_session(text, numeric, integer, jsonb) from public, anon;
grant execute on function public.complete_bot_session(text, numeric, integer, jsonb) to authenticated;

-- ============================================================================
-- 9. RPC: request_withdrawal(...) — DEDUCTS REALIZED PROFIT FIRST, THEN PRINCIPAL
-- ============================================================================
create or replace function public.request_withdrawal(
  p_amount_usd numeric,
  p_asset text,
  p_network text,
  p_network_label text,
  p_wallet_address text default null,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_verified_user();
  v_amount numeric(14,2) := round(p_amount_usd, 2);
  v_wallet public.wallets%rowtype;
  v_profile public.profiles%rowtype;
  v_running boolean;
  v_available numeric(14,2);
  v_from_profit numeric(14,2);
  v_from_principal numeric(14,2);
  v_wd_id uuid;
  v_next_plan record;
begin
  if v_amount is null or v_amount <= 0 then
    raise exception 'Enter a valid withdrawal amount';
  end if;

  select * into v_wallet from public.wallets where user_id = v_uid for update;
  select * into v_profile from public.profiles where id = v_uid;

  select exists (
    select 1 from public.bot_sessions where user_id = v_uid and status = 'running'
  ) into v_running;

  if v_running then
    raise exception 'Withdrawals are locked while a bot session is actively running';
  end if;

  v_available := v_wallet.principal_balance + v_wallet.realized_profit_balance;
  if v_amount > v_available then
    raise exception 'Insufficient available balance ($%)', v_available;
  end if;

  -- Canonical double-entry order: deduct from realized_profit_balance FIRST, then principal_balance
  v_from_profit := least(v_amount, v_wallet.realized_profit_balance);
  v_from_principal := round(v_amount - v_from_profit, 2);

  select * into v_next_plan from private.plan_for_amount(v_wallet.principal_balance - v_from_principal);

  insert into public.withdrawal_requests (
    user_id, email, amount_usd, plan_id, asset, network, network_label, wallet_address, status
  )
  values (
    v_uid,
    coalesce(nullif(lower(trim(p_email)), ''), v_profile.email),
    v_amount,
    v_wallet.active_plan_id,
    left(trim(p_asset), 16),
    left(trim(p_network), 32),
    left(trim(p_network_label), 64),
    nullif(left(trim(coalesce(p_wallet_address, '')), 200), ''),
    'completed'
  )
  returning id into v_wd_id;

  update public.wallets
  set realized_profit_balance = realized_profit_balance - v_from_profit,
      principal_balance = principal_balance - v_from_principal,
      active_plan_id = v_next_plan.plan_id,
      updated_at = now()
  where user_id = v_uid
  returning * into v_wallet;

  if v_from_profit > 0 then
    insert into public.ledger_entries (
      user_id, entry_type, bucket, direction, amount, signed_amount,
      balance_after_principal, balance_after_profit, balance_after_bonus,
      reference_type, reference_id, idempotency_key, note
    )
    values (
      v_uid, 'withdraw_profit', 'realized_profit', 'debit', v_from_profit, -v_from_profit,
      v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
      'withdrawal_request', v_wd_id::text, 'wd_profit:' || v_wd_id::text,
      'Crypto withdrawal from realized profit via ' || left(trim(p_network_label), 64)
    );
  end if;

  if v_from_principal > 0 then
    insert into public.ledger_entries (
      user_id, entry_type, bucket, direction, amount, signed_amount,
      balance_after_principal, balance_after_profit, balance_after_bonus,
      reference_type, reference_id, idempotency_key, note
    )
    values (
      v_uid, 'withdraw_principal', 'principal', 'debit', v_from_principal, -v_from_principal,
      v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
      'withdrawal_request', v_wd_id::text, 'wd_principal:' || v_wd_id::text,
      'Crypto withdrawal from principal via ' || left(trim(p_network_label), 64)
    );
  end if;

  return jsonb_build_object(
    'withdrawal_id', v_wd_id,
    'from_profit', v_from_profit,
    'from_principal', v_from_principal,
    'snapshot', public.get_wallet_snapshot()
  );
end;
$$;

revoke all on function public.request_withdrawal(numeric, text, text, text, text, text) from public, anon;
grant execute on function public.request_withdrawal(numeric, text, text, text, text, text) to authenticated;
