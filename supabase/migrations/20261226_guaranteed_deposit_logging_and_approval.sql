-- Migration: 20261226_guaranteed_deposit_logging_and_approval.sql
-- Purpose:
--   1. Guaranteed public.deposit_requests logging ($10 Starter through $10,000 Sovereign)
--      with wallet_address, credited flag, reviewed_at, and optional tx_hash.
--   2. Safe, idempotent handle_deposit_approval() BEFORE UPDATE trigger that atomically
--      credits user principal_balance ONCE when status changes to 'approved' (both via
--      Admin Review RPC and manual Supabase Table Editor edits).
--   3. When status changes to 'rejected', balance is untouched and credited stays false.
--   4. Strict RLS + explicit Data API grants + PostgREST schema cache reload.
--   5. Frictionless profile creation on sign-up (public.profiles auto-sync).
--
-- Target: Supabase Postgres 15+ (project ref: qpfmlwcnwkwdjlluymqx)
-- Safe to paste and run multiple times (idempotent) in Supabase SQL Editor.

-- ============================================================================
-- 0. Private schema (never exposed to Data API)
-- ============================================================================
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

-- ============================================================================
-- 1. Profiles & frictionless auth user provisioning
-- ============================================================================
alter table public.profiles
  add column if not exists is_admin boolean not null default false,
  add column if not exists first_login_at timestamptz,
  add column if not exists bonus_offer_seen_at timestamptz,
  add column if not exists bonus_expires_at timestamptz,
  add column if not exists first_login_bonus_claimed_at timestamptz;

create or replace function private.protect_profile_admin_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and new.is_admin is distinct from old.is_admin then
    new.is_admin := old.is_admin;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_admin on public.profiles;
create trigger profiles_protect_admin
  before update on public.profiles
  for each row execute function private.protect_profile_admin_flag();

alter table public.profiles enable row level security;
grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ( (select auth.uid()) = id );

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ( (select auth.uid()) = id and is_admin = false );

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ( (select auth.uid()) = id )
  with check ( (select auth.uid()) = id );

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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Auth helper functions (frictionless: requires signed-in auth.uid() only)
create or replace function private.assert_authenticated_user()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  return v_uid;
end;
$$;

revoke all on function private.assert_authenticated_user() from public, anon, authenticated;

create or replace function private.assert_verified_user()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.assert_authenticated_user();
end;
$$;

revoke all on function private.assert_verified_user() from public, anon, authenticated;

create or replace function private.assert_admin_user()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
begin
  if current_setting('request.jwt.claim.role', true) = 'service_role' then
    return v_uid;
  end if;

  if v_uid is null then
    raise exception 'Admin authentication required';
  end if;

  select is_admin into v_is_admin
  from public.profiles
  where id = v_uid;

  if not coalesce(v_is_admin, false) then
    raise exception 'Admin privileges required';
  end if;

  return v_uid;
end;
$$;

revoke all on function private.assert_admin_user() from public, anon, authenticated;

-- ============================================================================
-- 2. Plan helper ($10 Starter through $10,000 Sovereign)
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
      when p_amount >= 10    then 'starter'
      else null
    end,
    case
      when p_amount >= 10000 then 'Sovereign'
      when p_amount >= 2500  then 'Elite'
      when p_amount >= 1000  then 'Private'
      when p_amount >= 500   then 'Prime'
      when p_amount >= 100   then 'Core'
      when p_amount >= 10    then 'Starter'
      else null
    end,
    case
      when p_amount >= 10000 then 40
      when p_amount >= 2500  then 35
      when p_amount >= 1000  then 30
      when p_amount >= 500   then 25
      when p_amount >= 100   then 20
      when p_amount >= 10    then 15
      else 0
    end,
    case
      when p_amount >= 10000 then 1
      when p_amount >= 2500  then 4
      when p_amount >= 1000  then 7
      when p_amount >= 500   then 11
      when p_amount >= 100   then 11
      when p_amount >= 10    then 12
      else 0
    end,
    case
      when p_amount >= 10000 then 0::numeric
      when p_amount >= 2500  then 3::numeric
      when p_amount >= 1000  then 5::numeric
      when p_amount >= 500   then 7::numeric
      when p_amount >= 100   then 10::numeric
      when p_amount >= 10    then 12::numeric
      else 0::numeric
    end,
    case
      when p_amount >= 10000 then 12
      when p_amount >= 2500  then 5
      when p_amount >= 1000  then 3
      when p_amount >= 500   then 2
      when p_amount >= 100   then 2
      when p_amount >= 10    then 1
      else 0
    end;
$$;

revoke all on function private.plan_for_amount(numeric) from public, anon, authenticated;

-- ============================================================================
-- 3. Ensure wallets & ledger_entries exist with Starter plan support
-- ============================================================================
create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  principal_balance numeric(14,2) not null default 0 check (principal_balance >= 0),
  realized_profit_balance numeric(14,2) not null default 0 check (realized_profit_balance >= 0),
  bonus_balance numeric(14,2) not null default 0 check (bonus_balance >= 0),
  active_plan_id text,
  confirmed_deposits_count integer not null default 0 check (confirmed_deposits_count >= 0),
  completed_sessions_count integer not null default 0 check (completed_sessions_count >= 0),
  sessions_used_today integer not null default 0 check (sessions_used_today >= 0),
  last_session_day date,
  cooldown_end_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.wallets drop constraint if exists wallets_active_plan_id_check;
alter table public.wallets
  add constraint wallets_active_plan_id_check
  check (active_plan_id is null or active_plan_id in ('starter', 'core', 'prime', 'private', 'elite', 'sovereign'));

drop trigger if exists wallets_set_updated_at on public.wallets;
create trigger wallets_set_updated_at
  before update on public.wallets
  for each row execute function private.set_updated_at();

alter table public.wallets enable row level security;
revoke all on table public.wallets from anon, authenticated;
grant select on table public.wallets to authenticated;

drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own"
  on public.wallets for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_type text not null check (
    entry_type in ('deposit', 'bonus', 'session_profit', 'session_loss', 'withdraw_profit', 'withdraw_principal')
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

alter table public.ledger_entries enable row level security;
revoke all on table public.ledger_entries from anon, authenticated;
grant select on table public.ledger_entries to authenticated;

drop policy if exists "ledger_entries_select_own" on public.ledger_entries;
create policy "ledger_entries_select_own"
  on public.ledger_entries for select
  to authenticated
  using ( (select auth.uid()) = user_id );

-- ============================================================================
-- 4. public.deposit_requests schema: guaranteed logging columns & constraints
-- ============================================================================
create table if not exists public.deposit_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null default '',
  amount_usd numeric(14,2) not null,
  plan_id text not null default 'starter',
  plan_name text not null default 'Starter',
  asset text not null default 'BSC',
  network text not null default 'BSC',
  network_label text not null default 'BSC (BNB Smart Chain)',
  wallet_address text,
  receiving_address text,
  tx_hash text,
  status text not null default 'pending',
  credited boolean not null default false,
  verification_expires_at timestamptz default (now() + interval '5 minutes'),
  idempotency_key text unique,
  rejection_reason text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.deposit_requests
  add column if not exists amount_usd numeric(14,2) not null default 10,
  add column if not exists network_label text not null default 'BSC (BNB Smart Chain)',
  add column if not exists wallet_address text,
  add column if not exists receiving_address text,
  add column if not exists tx_hash text,
  add column if not exists status text not null default 'pending',
  add column if not exists credited boolean not null default false,
  add column if not exists verification_expires_at timestamptz default (now() + interval '5 minutes'),
  add column if not exists idempotency_key text,
  add column if not exists rejection_reason text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

alter table public.deposit_requests
  alter column status set default 'pending',
  alter column credited set default false;

-- Backfill wallet_address / receiving_address & credited for legacy rows
update public.deposit_requests
set wallet_address = coalesce(wallet_address, receiving_address),
    receiving_address = coalesce(receiving_address, wallet_address)
where wallet_address is null or receiving_address is null;

update public.deposit_requests
set credited = true
where status in ('confirmed', 'approved') and credited = false;

-- Update constraints cleanly
alter table public.deposit_requests drop constraint if exists deposit_requests_plan_id_check;
alter table public.deposit_requests
  add constraint deposit_requests_plan_id_check
  check (plan_id in ('starter', 'core', 'prime', 'private', 'elite', 'sovereign'));

alter table public.deposit_requests drop constraint if exists deposit_requests_amount_usd_check;
alter table public.deposit_requests
  add constraint deposit_requests_amount_usd_check
  check (amount_usd >= 10 and amount_usd <= 10000000);

alter table public.deposit_requests drop constraint if exists deposit_requests_status_check;
alter table public.deposit_requests
  add constraint deposit_requests_status_check
  check (status in ('pending', 'approved', 'confirmed', 'rejected'));

-- Ensure unique idempotency_key & unique non-empty tx_hash (excluding rejected)
create unique index if not exists deposit_requests_idempotency_key_idx
  on public.deposit_requests (idempotency_key)
  where idempotency_key is not null;

create unique index if not exists deposit_requests_tx_hash_unique_idx
  on public.deposit_requests (lower(tx_hash))
  where tx_hash is not null and btrim(tx_hash) <> '' and status <> 'rejected';

create index if not exists deposit_requests_user_created_idx
  on public.deposit_requests (user_id, created_at desc);

create index if not exists deposit_requests_status_idx
  on public.deposit_requests (status, created_at desc);

-- ============================================================================
-- 5. Triggers: Enforce pending on INSERT + Atomic idempotent approval on UPDATE
-- ============================================================================
create or replace function private.enforce_deposit_insert_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan record;
  v_wallet_principal numeric(14,2) := 0;
begin
  -- Sync wallet_address <-> receiving_address
  new.wallet_address := nullif(left(trim(coalesce(new.wallet_address, new.receiving_address, '')), 128), '');
  new.receiving_address := new.wallet_address;
  new.tx_hash := nullif(left(trim(coalesce(new.tx_hash, '')), 160), '');
  new.idempotency_key := coalesce(
    nullif(left(trim(coalesce(new.idempotency_key, '')), 120), ''),
    'dep_req:' || gen_random_uuid()::text
  );
  new.verification_expires_at := coalesce(new.verification_expires_at, now() + interval '5 minutes');

  -- Prevent client spoofing of status, credited, or reviewer metadata on INSERT
  if current_user in ('authenticated', 'anon') then
    new.status := 'pending';
    new.credited := false;
    new.reviewed_at := null;
    new.reviewed_by := null;
    if auth.uid() is not null then
      new.user_id := auth.uid();
    end if;
    if coalesce(trim(new.email), '') = '' then
      select coalesce(email, '') into new.email from public.profiles where id = new.user_id;
    end if;
  end if;

  -- Compute tier accurately from principal + deposit amount
  select coalesce(principal_balance, 0) into v_wallet_principal
  from public.wallets
  where user_id = new.user_id;

  select * into v_plan from private.plan_for_amount(coalesce(v_wallet_principal, 0) + new.amount_usd);
  if v_plan.plan_id is not null then
    new.plan_id := v_plan.plan_id;
    new.plan_name := v_plan.plan_name;
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_deposit_insert_defaults() from public, anon, authenticated;

drop trigger if exists deposit_requests_enforce_pending on public.deposit_requests;
create trigger deposit_requests_enforce_pending
  before insert on public.deposit_requests
  for each row execute function private.enforce_deposit_insert_defaults();

-- Canonical idempotent approval / rejection trigger (works via Admin RPC AND Supabase Table Editor!)
create or replace function private.handle_deposit_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet public.wallets%rowtype;
  v_profile public.profiles%rowtype;
  v_plan record;
  v_bonus_amount numeric(14,2) := 0;
  v_is_admin boolean := false;
  v_active_exists boolean := false;
  v_duration_sec integer;
  v_session_key text;
  v_sessions_today integer;
begin
  -- Block normal authenticated/anon callers from self-approving or altering credited flag
  if current_user in ('authenticated', 'anon')
     and current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    select is_admin into v_is_admin from public.profiles where id = auth.uid();
    if not coalesce(v_is_admin, false) then
      if new.status is distinct from old.status or new.credited is distinct from old.credited then
        raise exception 'Only admins can update deposit status or credited state';
      end if;
    end if;
  end if;

  -- Never allow reverting an already-credited deposit back to uncredited
  if old.credited = true then
    new.credited := true;
    return new;
  end if;

  -- REJECTED: leave wallet balance completely untouched, keep credited = false
  if new.status = 'rejected' then
    new.credited := false;
    new.reviewed_at := coalesce(new.reviewed_at, now());
    new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
    return new;
  end if;

  -- APPROVED: run atomically ONLY on transition into 'approved' when OLD.credited = false
  if new.status = 'approved'
     and old.status is distinct from 'approved'
     and old.credited = false then

    insert into public.wallets (user_id) values (new.user_id) on conflict (user_id) do nothing;
    select * into v_wallet from public.wallets where user_id = new.user_id for update;
    select * into v_profile from public.profiles where id = new.user_id for update;
    select * into v_plan from private.plan_for_amount(v_wallet.principal_balance + new.amount_usd);

    update public.wallets
    set principal_balance = principal_balance + new.amount_usd,
        active_plan_id = coalesce(v_plan.plan_id, active_plan_id),
        confirmed_deposits_count = confirmed_deposits_count + 1,
        updated_at = now()
    where user_id = new.user_id
    returning * into v_wallet;

    insert into public.ledger_entries (
      user_id, entry_type, bucket, direction, amount, signed_amount,
      balance_after_principal, balance_after_profit, balance_after_bonus,
      reference_type, reference_id, idempotency_key, note
    )
    values (
      new.user_id, 'deposit', 'principal', 'credit', new.amount_usd, new.amount_usd,
      v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
      'deposit_request', new.id::text, 'dep_credit:' || new.id::text,
      'Approved crypto deposit via ' || new.network_label || ' (' || coalesce(v_plan.plan_name, new.plan_name) || ')'
    )
    on conflict (idempotency_key) do nothing;

    -- Optional one-time 30-min 15% first-time login bonus
    if v_profile.first_login_bonus_claimed_at is null
       and v_profile.bonus_expires_at is not null
       and new.created_at <= v_profile.bonus_expires_at then
      v_bonus_amount := round(new.amount_usd * 0.15, 2);

      update public.profiles
      set first_login_bonus_claimed_at = now(), updated_at = now()
      where id = new.user_id;

      update public.wallets
      set bonus_balance = bonus_balance + v_bonus_amount, updated_at = now()
      where user_id = new.user_id
      returning * into v_wallet;

      insert into public.ledger_entries (
        user_id, entry_type, bucket, direction, amount, signed_amount,
        balance_after_principal, balance_after_profit, balance_after_bonus,
        reference_type, reference_id, idempotency_key, note
      )
      values (
        new.user_id, 'bonus', 'bonus', 'credit', v_bonus_amount, v_bonus_amount,
        v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
        'first_login_bonus', new.id::text, 'bonus:first_login:' || new.user_id::text,
        '15% first-login deposit bonus on $' || new.amount_usd::text
      )
      on conflict (idempotency_key) do nothing;
    end if;

    -- Mark deposit atomically credited & reviewed
    new.credited := true;
    new.reviewed_at := coalesce(new.reviewed_at, now());
    new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
    if v_plan.plan_id is not null then
      new.plan_id := v_plan.plan_id;
      new.plan_name := v_plan.plan_name;
    end if;

    -- Auto-start a bot session if bot_sessions table exists and user is idle
    if to_regclass('public.bot_sessions') is not null then
      select exists (
        select 1 from public.bot_sessions
        where user_id = new.user_id and status in ('running', 'paused')
      ) into v_active_exists;

      if not v_active_exists
         and v_plan.plan_id is not null
         and (v_wallet.cooldown_end_at is null or v_wallet.cooldown_end_at <= now()) then
        v_duration_sec := v_plan.session_minutes * 60;
        v_session_key := 'sess-' || extract(epoch from now())::bigint::text || '-' || floor(random() * 9000 + 1000)::int::text;
        v_sessions_today := case when v_wallet.last_session_day = current_date then v_wallet.sessions_used_today + 1 else 1 end;

        insert into public.bot_sessions (
          user_id, client_session_key, plan_id, plan_name, principal_usd,
          duration_sec, profit_fee_pct, status, session_end_at, remaining_sec
        )
        values (
          new.user_id, v_session_key, v_plan.plan_id, v_plan.plan_name, v_wallet.principal_balance,
          v_duration_sec, v_plan.profit_fee_pct, 'running',
          now() + make_interval(secs => v_duration_sec), v_duration_sec
        );

        update public.wallets
        set sessions_used_today = v_sessions_today,
            last_session_day = current_date,
            cooldown_end_at = null,
            updated_at = now()
        where user_id = new.user_id;
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.handle_deposit_approval() from public, anon, authenticated;

drop trigger if exists deposit_requests_handle_approval on public.deposit_requests;
create trigger deposit_requests_handle_approval
  before update on public.deposit_requests
  for each row execute function private.handle_deposit_approval();

-- ============================================================================
-- 6. Strict RLS & Data API grants on public.deposit_requests
--    Normal users: INSERT pending own row + SELECT own rows ONLY.
--    Normal users CANNOT UPDATE status or credited.
-- ============================================================================
alter table public.deposit_requests enable row level security;

revoke all on table public.deposit_requests from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select, insert on table public.deposit_requests to authenticated;

drop policy if exists "deposit_requests_insert_anon" on public.deposit_requests;
drop policy if exists "deposit_requests_select_own" on public.deposit_requests;
drop policy if exists "deposit_requests_insert_own" on public.deposit_requests;
drop policy if exists "deposit_requests_update_own" on public.deposit_requests;

create policy "deposit_requests_select_own"
  on public.deposit_requests for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "deposit_requests_insert_own"
  on public.deposit_requests for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and credited = false
  );

-- ============================================================================
-- 7. Update RPCs to route through trigger & expose wallet_address + credited
-- ============================================================================
drop function if exists public.record_deposit_with_bonus(numeric, text, text, text, text);

create or replace function public.approve_deposit(p_deposit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer uuid := private.assert_admin_user();
  v_dep public.deposit_requests%rowtype;
begin
  select * into v_dep
  from public.deposit_requests
  where id = p_deposit_id
  for update;

  if not found then
    raise exception 'Deposit request not found';
  end if;

  if v_dep.status in ('approved', 'confirmed') or v_dep.credited = true then
    return jsonb_build_object(
      'already_approved', true,
      'deposit_id', v_dep.id,
      'credited', v_dep.credited
    );
  end if;

  if v_dep.status <> 'pending' then
    raise exception 'Deposit is in % status and cannot be approved', v_dep.status;
  end if;

  -- Trigger private.handle_deposit_approval() atomically credits balance & sets credited = true
  update public.deposit_requests
  set status = 'approved',
      reviewed_by = v_reviewer,
      reviewed_at = now()
  where id = v_dep.id
  returning * into v_dep;

  return jsonb_build_object(
    'approved', true,
    'deposit_id', v_dep.id,
    'credited', v_dep.credited,
    'status', v_dep.status,
    'amount_usd', v_dep.amount_usd
  );
end;
$$;

revoke all on function public.approve_deposit(uuid) from public, anon;
grant execute on function public.approve_deposit(uuid) to authenticated, service_role;

create or replace function public.reject_deposit(p_deposit_id uuid, p_reason text default 'Payment not verified')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer uuid := private.assert_admin_user();
begin
  update public.deposit_requests
  set status = 'rejected',
      rejection_reason = left(trim(coalesce(p_reason, 'Payment not verified')), 240),
      reviewed_by = v_reviewer,
      reviewed_at = now()
  where id = p_deposit_id and status = 'pending';

  return jsonb_build_object('rejected', found, 'deposit_id', p_deposit_id);
end;
$$;

revoke all on function public.reject_deposit(uuid, text) from public, anon;
grant execute on function public.reject_deposit(uuid, text) to authenticated, service_role;

create or replace function public.list_pending_deposits_admin()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_admin_user();
  return (
    select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb)
    from (
      select d.id, d.user_id, d.email, d.amount_usd, d.plan_name, d.asset,
             d.network, d.network_label,
             coalesce(d.wallet_address, d.receiving_address) as wallet_address,
             d.receiving_address, d.tx_hash, d.status, d.credited,
             d.verification_expires_at, d.reviewed_at, d.created_at
      from public.deposit_requests d
      where d.status = 'pending'
      order by d.created_at desc
      limit 100
    ) q
  );
end;
$$;

revoke all on function public.list_pending_deposits_admin() from public, anon;
grant execute on function public.list_pending_deposits_admin() to authenticated, service_role;

create or replace function public.get_wallet_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_authenticated_user();
  v_wallet public.wallets%rowtype;
  v_profile public.profiles%rowtype;
  v_active_session jsonb;
  v_last_completed jsonb;
  v_ledger jsonb;
  v_deposits jsonb;
  v_withdrawals jsonb;
  v_unrealized numeric(14,2) := 0;
  v_has_started boolean := false;
begin
  insert into public.wallets (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_wallet from public.wallets where user_id = v_uid;
  select * into v_profile from public.profiles where id = v_uid;

  if v_wallet.cooldown_end_at is not null and v_wallet.cooldown_end_at <= now() then
    update public.wallets set cooldown_end_at = null, updated_at = now()
    where user_id = v_uid returning * into v_wallet;
  end if;

  if to_regclass('public.bot_sessions') is not null then
    select jsonb_build_object(
      'id', bs.id, 'client_session_key', bs.client_session_key, 'plan_id', bs.plan_id,
      'plan_name', bs.plan_name, 'principal_usd', bs.principal_usd, 'duration_sec', bs.duration_sec,
      'gross_pnl', bs.gross_pnl, 'profit_fee_pct', bs.profit_fee_pct, 'fee_usd', bs.fee_usd,
      'net_pnl', bs.net_pnl, 'total_fills', bs.total_fills, 'status', bs.status,
      'started_at', bs.started_at, 'session_end_at', bs.session_end_at,
      'remaining_sec', bs.remaining_sec, 'series_json', bs.series_json
    ), bs.net_pnl
    into v_active_session, v_unrealized
    from public.bot_sessions bs
    where bs.user_id = v_uid and bs.status in ('running', 'paused')
    order by bs.started_at desc limit 1;

    select jsonb_build_object(
      'id', bs.id, 'plan_id', bs.plan_id, 'plan_name', bs.plan_name,
      'gross_pnl', bs.gross_pnl, 'profit_fee_pct', bs.profit_fee_pct,
      'fee_usd', bs.fee_usd, 'net_pnl', bs.net_pnl,
      'total_fills', bs.total_fills, 'duration_sec', bs.duration_sec,
      'ended_at', bs.ended_at, 'series_json', bs.series_json
    )
    into v_last_completed
    from public.bot_sessions bs
    where bs.user_id = v_uid and bs.status = 'completed'
    order by bs.ended_at desc nulls last limit 1;
  end if;

  v_unrealized := coalesce(v_unrealized, 0);

  select coalesce(jsonb_agg(row_to_json(le_sub)), '[]'::jsonb) into v_ledger
  from (
    select id, entry_type, bucket, direction, amount, signed_amount,
           balance_after_principal, balance_after_profit, balance_after_bonus,
           reference_type, reference_id, note, created_at
    from public.ledger_entries
    where user_id = v_uid
    order by created_at desc limit 40
  ) le_sub;

  select coalesce(jsonb_agg(row_to_json(dr_sub)), '[]'::jsonb) into v_deposits
  from (
    select id, amount_usd, plan_id, plan_name, asset, network, network_label,
           coalesce(wallet_address, receiving_address) as wallet_address,
           receiving_address, tx_hash, status, credited,
           verification_expires_at, rejection_reason, reviewed_at, created_at
    from public.deposit_requests
    where user_id = v_uid
    order by created_at desc limit 20
  ) dr_sub;

  if to_regclass('public.withdrawal_requests') is not null then
    select coalesce(jsonb_agg(row_to_json(wr_sub)), '[]'::jsonb) into v_withdrawals
    from (
      select id, amount_usd, fee_usd, net_amount_usd, plan_id, asset, network,
             network_label, wallet_address, status, created_at
      from public.withdrawal_requests
      where user_id = v_uid
      order by created_at desc limit 20
    ) wr_sub;
  else
    v_withdrawals := '[]'::jsonb;
  end if;

  v_has_started := (
    v_wallet.confirmed_deposits_count > 0
    or v_wallet.completed_sessions_count > 0
    or v_active_session is not null
  );

  return jsonb_build_object(
    'server_now', now(),
    'is_admin', coalesce(v_profile.is_admin, false),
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
    'deposit_requests', v_deposits,
    'withdrawal_requests', v_withdrawals,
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
-- 8. Reload PostgREST schema cache (fixes PGRST204 / API DISABLED / stale cache)
-- ============================================================================
notify pgrst, 'reload config';
notify pgrst, 'reload schema';

-- ============================================================================
-- 9. Optional Verification Queries (run separately in SQL Editor to verify)
-- ============================================================================
-- Grant admin access to your own account:
--   update public.profiles set is_admin = true where email = 'your-admin-email@domain.com';
--
-- Verify Data API grants & RLS status:
--   select tablename, rowsecurity from pg_tables
--   where schemaname = 'public' and tablename in ('profiles', 'wallets', 'deposit_requests', 'ledger_entries');
--
--   select grantee, table_name, privilege_type
--   from information_schema.role_table_grants
--   where table_schema = 'public' and table_name = 'deposit_requests'
--     and grantee in ('anon', 'authenticated');
