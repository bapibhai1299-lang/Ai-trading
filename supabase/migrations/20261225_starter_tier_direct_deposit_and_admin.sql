-- Migration: $10 Starter Entry Plan, Direct Trust Wallet Deposit Flow (5-min verification),
-- Admin Approval Queue, Idempotent Double-Entry Crediting, and Frictionless Auth.
-- Target: Supabase Postgres 15+ (project ref: qpfmlwcnwkwdjlluymqx)

-- ============================================================================
-- 1. Profile columns: add protected is_admin flag (never editable by end users)
-- ============================================================================
alter table public.profiles
  add column if not exists is_admin boolean not null default false;

-- Prevent non-admin users from escalating their own is_admin flag via UPDATE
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

-- Frictionless auth helper: requires signed-in auth.uid() without blocking email-confirmation lock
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
  -- Allow service_role calls (e.g., from Edge Function webhook/worker)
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
-- 2. Expand plan CHECK constraints to include 'starter' ($10) & lower min deposit to $10
-- ============================================================================
alter table public.wallets drop constraint if exists wallets_active_plan_id_check;
alter table public.wallets
  add constraint wallets_active_plan_id_check
  check (active_plan_id is null or active_plan_id in ('starter', 'core', 'prime', 'private', 'elite', 'sovereign'));

alter table public.deposit_requests drop constraint if exists deposit_requests_plan_id_check;
alter table public.deposit_requests
  add constraint deposit_requests_plan_id_check
  check (plan_id in ('starter', 'core', 'prime', 'private', 'elite', 'sovereign'));

alter table public.deposit_requests drop constraint if exists deposit_requests_amount_usd_check;
alter table public.deposit_requests
  add constraint deposit_requests_amount_usd_check
  check (amount_usd >= 10 and amount_usd <= 10000000);

alter table public.withdrawal_requests drop constraint if exists withdrawal_requests_plan_id_check;
alter table public.withdrawal_requests
  add constraint withdrawal_requests_plan_id_check
  check (plan_id is null or plan_id in ('starter', 'core', 'prime', 'private', 'elite', 'sovereign'));

alter table public.bot_sessions drop constraint if exists bot_sessions_plan_id_check;
alter table public.bot_sessions
  add constraint bot_sessions_plan_id_check
  check (plan_id in ('starter', 'core', 'prime', 'private', 'elite', 'sovereign'));

-- Direct Trust Wallet deposit columns + idempotency + 5-min verification window
alter table public.deposit_requests
  add column if not exists receiving_address text check (receiving_address is null or char_length(receiving_address) <= 128),
  add column if not exists tx_hash text check (tx_hash is null or char_length(tx_hash) <= 160),
  add column if not exists verification_expires_at timestamptz,
  add column if not exists idempotency_key text unique,
  add column if not exists rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 240),
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

create unique index if not exists deposit_requests_tx_hash_unique_idx
  on public.deposit_requests (lower(tx_hash))
  where tx_hash is not null and btrim(tx_hash) <> '' and status <> 'rejected';

-- Multi-network withdrawal fee & net receive columns + idempotency
alter table public.withdrawal_requests
  add column if not exists fee_usd numeric(14,2) not null default 0 check (fee_usd >= 0),
  add column if not exists net_amount_usd numeric(14,2) not null default 0 check (net_amount_usd >= 0),
  add column if not exists idempotency_key text unique;

-- Update plan lookup helper to include Starter ($10+)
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

-- Fixed server-side network fee map
create or replace function private.network_fee_usd(p_network text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case lower(trim(coalesce(p_network, '')))
    when 'bsc' then 0.50
    when 'bnb smart chain' then 0.50
    when 'eth' then 3.50
    when 'ethereum' then 3.50
    when 'sol' then 0.25
    when 'solana' then 0.25
    when 'trx' then 1.00
    when 'tron' then 1.00
    when 'arb' then 0.35
    when 'arbitrum' then 0.35
    when 'base' then 0.25
    when 'btc' then 4.00
    when 'bitcoin' then 4.00
    else 1.00
  end::numeric(14,2);
$$;

revoke all on function private.network_fee_usd(text) from public, anon, authenticated;

-- ============================================================================
-- 3. Update get_wallet_snapshot() with is_admin, pending deposits, and withdrawals
-- ============================================================================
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
  where bs.user_id = v_uid and bs.status in ('running', 'paused')
  order by bs.started_at desc limit 1;

  v_unrealized := coalesce(v_unrealized, 0);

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
           receiving_address, tx_hash, status, verification_expires_at, rejection_reason, created_at
    from public.deposit_requests
    where user_id = v_uid
    order by created_at desc limit 20
  ) dr_sub;

  select coalesce(jsonb_agg(row_to_json(wr_sub)), '[]'::jsonb) into v_withdrawals
  from (
    select id, amount_usd, fee_usd, net_amount_usd, plan_id, asset, network,
           network_label, wallet_address, status, created_at
    from public.withdrawal_requests
    where user_id = v_uid
    order by created_at desc limit 20
  ) wr_sub;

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

-- Frictionless init_first_login_bonus (runs on first login without blocking code wall)
create or replace function public.init_first_login_bonus()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_authenticated_user();
  v_profile public.profiles%rowtype;
begin
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    insert into public.profiles (id, email, full_name)
    select id, coalesce(email, ''), coalesce(left(trim(coalesce(raw_user_meta_data ->> 'full_name', '')), 120), '')
    from auth.users where id = v_uid
    returning * into v_profile;
  end if;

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
-- 4. RPC: create_pending_deposit(...) — NEVER auto-credits client clicks!
-- Starts a server-anchored 5-minute verification window with idempotency key.
-- ============================================================================
create or replace function public.create_pending_deposit(
  p_amount_usd numeric,
  p_asset text,
  p_network text,
  p_network_label text,
  p_receiving_address text,
  p_tx_hash text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_authenticated_user();
  v_amount numeric(14,2) := round(p_amount_usd, 2);
  v_wallet public.wallets%rowtype;
  v_profile public.profiles%rowtype;
  v_plan record;
  v_existing public.deposit_requests%rowtype;
  v_created public.deposit_requests%rowtype;
  v_tx text := nullif(left(trim(coalesce(p_tx_hash, '')), 160), '');
  v_idem text := nullif(left(trim(coalesce(p_idempotency_key, '')), 120), '');
begin
  if v_amount is null or v_amount < 10 or v_amount > 10000000 then
    raise exception 'Minimum deposit is $10.00 USD equivalent';
  end if;

  if v_idem is not null then
    select * into v_existing
    from public.deposit_requests
    where user_id = v_uid and idempotency_key = v_idem
    limit 1;
    if found then
      return jsonb_build_object(
        'deposit', row_to_json(v_existing),
        'snapshot', public.get_wallet_snapshot()
      );
    end if;
  end if;

  insert into public.wallets (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_wallet from public.wallets where user_id = v_uid;
  select * into v_profile from public.profiles where id = v_uid;
  select * into v_plan from private.plan_for_amount(v_wallet.principal_balance + v_amount);

  insert into public.deposit_requests (
    user_id, email, amount_usd, plan_id, plan_name,
    asset, network, network_label, receiving_address, tx_hash,
    status, verification_expires_at, idempotency_key
  )
  values (
    v_uid,
    v_profile.email,
    v_amount,
    v_plan.plan_id,
    v_plan.plan_name,
    left(trim(p_asset), 16),
    left(trim(p_network), 32),
    left(trim(p_network_label), 64),
    left(trim(p_receiving_address), 128),
    v_tx,
    'pending',
    now() + interval '5 minutes',
    coalesce(v_idem, 'dep_req:' || gen_random_uuid()::text)
  )
  returning * into v_created;

  return jsonb_build_object(
    'deposit', row_to_json(v_created),
    'snapshot', public.get_wallet_snapshot()
  );
end;
$$;

revoke all on function public.create_pending_deposit(numeric, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_pending_deposit(numeric, text, text, text, text, text, text) to authenticated;

-- ============================================================================
-- 5. Admin / Webhook-only atomic approval & rejection RPCs (idempotent!)
-- ============================================================================
create or replace function public.approve_deposit(p_deposit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer uuid := private.assert_admin_user();
  v_dep public.deposit_requests%rowtype;
  v_wallet public.wallets%rowtype;
  v_profile public.profiles%rowtype;
  v_plan record;
  v_bonus_amount numeric(14,2) := 0;
  v_active_exists boolean := false;
  v_duration_sec integer;
  v_session_key text;
  v_sessions_today integer;
begin
  select * into v_dep
  from public.deposit_requests
  where id = p_deposit_id
  for update;

  if not found then
    raise exception 'Deposit request not found';
  end if;

  -- Strict idempotency: never credit twice
  if v_dep.status = 'confirmed' then
    return jsonb_build_object('already_confirmed', true, 'deposit_id', v_dep.id);
  end if;

  if v_dep.status <> 'pending' then
    raise exception 'Deposit is in % status and cannot be approved', v_dep.status;
  end if;

  insert into public.wallets (user_id) values (v_dep.user_id) on conflict (user_id) do nothing;
  select * into v_wallet from public.wallets where user_id = v_dep.user_id for update;
  select * into v_profile from public.profiles where id = v_dep.user_id for update;
  select * into v_plan from private.plan_for_amount(v_wallet.principal_balance + v_dep.amount_usd);

  update public.deposit_requests
  set status = 'confirmed',
      plan_id = v_plan.plan_id,
      plan_name = v_plan.plan_name,
      reviewed_by = v_reviewer,
      reviewed_at = now()
  where id = v_dep.id;

  update public.wallets
  set principal_balance = principal_balance + v_dep.amount_usd,
      active_plan_id = v_plan.plan_id,
      confirmed_deposits_count = confirmed_deposits_count + 1,
      updated_at = now()
  where user_id = v_dep.user_id
  returning * into v_wallet;

  insert into public.ledger_entries (
    user_id, entry_type, bucket, direction, amount, signed_amount,
    balance_after_principal, balance_after_profit, balance_after_bonus,
    reference_type, reference_id, idempotency_key, note
  )
  values (
    v_dep.user_id, 'deposit', 'principal', 'credit', v_dep.amount_usd, v_dep.amount_usd,
    v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
    'deposit_request', v_dep.id::text, 'dep_credit:' || v_dep.id::text,
    'Confirmed crypto deposit via ' || v_dep.network_label || ' (' || v_plan.plan_name || ')'
  )
  on conflict (idempotency_key) do nothing;

  -- One-time 30-minute 15% first-time login bonus check
  if v_profile.first_login_bonus_claimed_at is null
     and v_profile.bonus_expires_at is not null
     and v_dep.created_at <= v_profile.bonus_expires_at then
    v_bonus_amount := round(v_dep.amount_usd * 0.15, 2);

    update public.profiles
    set first_login_bonus_claimed_at = now(), updated_at = now()
    where id = v_dep.user_id;

    update public.wallets
    set bonus_balance = bonus_balance + v_bonus_amount, updated_at = now()
    where user_id = v_dep.user_id
    returning * into v_wallet;

    insert into public.ledger_entries (
      user_id, entry_type, bucket, direction, amount, signed_amount,
      balance_after_principal, balance_after_profit, balance_after_bonus,
      reference_type, reference_id, idempotency_key, note
    )
    values (
      v_dep.user_id, 'bonus', 'bonus', 'credit', v_bonus_amount, v_bonus_amount,
      v_wallet.principal_balance, v_wallet.realized_profit_balance, v_wallet.bonus_balance,
      'first_login_bonus', v_dep.id::text, 'bonus:first_login:' || v_dep.user_id::text,
      '15% first-login deposit bonus on $' || v_dep.amount_usd::text
    )
    on conflict (idempotency_key) do nothing;
  end if;

  -- Auto-start session if idle and not in cooldown
  select exists (
    select 1 from public.bot_sessions
    where user_id = v_dep.user_id and status in ('running', 'paused')
  ) into v_active_exists;

  if not v_active_exists and (v_wallet.cooldown_end_at is null or v_wallet.cooldown_end_at <= now()) then
    v_duration_sec := v_plan.session_minutes * 60;
    v_session_key := 'sess-' || extract(epoch from now())::bigint::text || '-' || floor(random() * 9000 + 1000)::int::text;
    v_sessions_today := case when v_wallet.last_session_day = current_date then v_wallet.sessions_used_today + 1 else 1 end;

    insert into public.bot_sessions (
      user_id, client_session_key, plan_id, plan_name, principal_usd,
      duration_sec, profit_fee_pct, status, session_end_at, remaining_sec
    )
    values (
      v_dep.user_id, v_session_key, v_plan.plan_id, v_plan.plan_name, v_wallet.principal_balance,
      v_duration_sec, v_plan.profit_fee_pct, 'running',
      now() + make_interval(secs => v_duration_sec), v_duration_sec
    );

    update public.wallets
    set sessions_used_today = v_sessions_today,
        last_session_day = current_date,
        cooldown_end_at = null,
        updated_at = now()
    where user_id = v_dep.user_id;
  end if;

  return jsonb_build_object(
    'approved', true,
    'deposit_id', v_dep.id,
    'bonus_credited', v_bonus_amount,
    'new_principal', v_wallet.principal_balance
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
             d.network, d.network_label, d.receiving_address, d.tx_hash,
             d.status, d.verification_expires_at, d.created_at
      from public.deposit_requests d
      where d.status = 'pending'
      order by d.created_at desc
      limit 50
    ) q
  );
end;
$$;

revoke all on function public.list_pending_deposits_admin() from public, anon;
grant execute on function public.list_pending_deposits_admin() to authenticated, service_role;

create or replace function public.update_withdrawal_status_admin(p_withdrawal_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_admin_user();
  if p_status not in ('pending', 'processing', 'completed', 'rejected') then
    raise exception 'Invalid withdrawal status';
  end if;
  update public.withdrawal_requests
  set status = p_status
  where id = p_withdrawal_id;
  return jsonb_build_object('updated', found, 'withdrawal_id', p_withdrawal_id, 'status', p_status);
end;
$$;

revoke all on function public.update_withdrawal_status_admin(uuid, text) from public, anon;
grant execute on function public.update_withdrawal_status_admin(uuid, text) to authenticated, service_role;

-- ============================================================================
-- 6. Update request_withdrawal(...) with $10+ rule, network fees, & Pending status
-- ============================================================================
create or replace function public.request_withdrawal(
  p_amount_usd numeric,
  p_asset text,
  p_network text,
  p_network_label text,
  p_wallet_address text default null,
  p_email text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_authenticated_user();
  v_amount numeric(14,2) := round(p_amount_usd, 2);
  v_wallet public.wallets%rowtype;
  v_profile public.profiles%rowtype;
  v_running boolean;
  v_available numeric(14,2);
  v_fee numeric(14,2);
  v_net numeric(14,2);
  v_from_profit numeric(14,2);
  v_from_principal numeric(14,2);
  v_wd_id uuid;
  v_next_plan record;
  v_idem text := nullif(left(trim(coalesce(p_idempotency_key, '')), 120), '');
begin
  if v_amount is null or v_amount < 10 then
    raise exception 'Minimum withdrawal is $10.00';
  end if;

  if v_idem is not null and exists (select 1 from public.withdrawal_requests where user_id = v_uid and idempotency_key = v_idem) then
    return jsonb_build_object('already_submitted', true, 'snapshot', public.get_wallet_snapshot());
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

  v_fee := private.network_fee_usd(p_network);
  v_net := greatest(0, round(v_amount - v_fee, 2));

  v_from_profit := least(v_amount, v_wallet.realized_profit_balance);
  v_from_principal := round(v_amount - v_from_profit, 2);
  select * into v_next_plan from private.plan_for_amount(v_wallet.principal_balance - v_from_principal);

  insert into public.withdrawal_requests (
    user_id, email, amount_usd, fee_usd, net_amount_usd, plan_id,
    asset, network, network_label, wallet_address, status, idempotency_key
  )
  values (
    v_uid, coalesce(nullif(lower(trim(p_email)), ''), v_profile.email),
    v_amount, v_fee, v_net, v_wallet.active_plan_id,
    left(trim(p_asset), 16), left(trim(p_network), 32), left(trim(p_network_label), 64),
    nullif(left(trim(coalesce(p_wallet_address, '')), 200), ''),
    'pending',
    coalesce(v_idem, 'wd_req:' || gen_random_uuid()::text)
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
      'Withdrawal (pending) from realized profit via ' || left(trim(p_network_label), 64)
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
      'Withdrawal (pending) from principal via ' || left(trim(p_network_label), 64)
    );
  end if;

  return jsonb_build_object(
    'withdrawal_id', v_wd_id,
    'fee_usd', v_fee,
    'net_amount_usd', v_net,
    'from_profit', v_from_profit,
    'from_principal', v_from_principal,
    'snapshot', public.get_wallet_snapshot()
  );
end;
$$;

revoke all on function public.request_withdrawal(numeric, text, text, text, text, text, text) from public, anon;
grant execute on function public.request_withdrawal(numeric, text, text, text, text, text, text) to authenticated;

-- Also update start_bot_session minimum from $100 to $10 and use assert_authenticated_user
create or replace function public.start_bot_session()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.assert_authenticated_user();
  v_wallet public.wallets%rowtype;
  v_plan record;
  v_active_exists boolean;
  v_sessions_today integer;
  v_duration_sec integer;
  v_session_key text;
begin
  select * into v_wallet from public.wallets where user_id = v_uid for update;
  if not found or v_wallet.principal_balance < 10 then
    raise exception 'Deposit at least $10 to unlock the Starter plan before starting a session';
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

-- ============================================================================
-- 7. Security & Frictionless Alignment with 20261224 migration
-- - Disable legacy client-callable auto-credit RPC record_deposit_with_bonus
-- - Relax private.assert_verified_user() to require authenticated auth.uid()
--   so pause_bot_session, resume_bot_session, and complete_bot_session work
--   seamlessly when email confirmation is disabled.
-- ============================================================================
drop function if exists public.record_deposit_with_bonus(numeric, text, text, text, text);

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
