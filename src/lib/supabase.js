import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce'
      }
    })
  : null;

export function getAuthRedirectUrl() {
  if (typeof window === 'undefined') return undefined;
  return window.location.origin;
}

export function formatSupabaseError(err, fallback = 'Unexpected backend error.') {
  if (!err) return fallback;
  const code = err.code ? `[${err.code}] ` : '';
  const msg = err.message || fallback;
  const isSchemaCacheMiss =
    err.code === 'PGRST204' ||
    String(msg).toLowerCase().includes('schema cache');
  const hint = err.hint
    ? ` (${err.hint})`
    : isSchemaCacheMiss
    ? ' (Run supabase/migrations/20261226_guaranteed_deposit_logging_and_approval.sql in Supabase SQL Editor and reload PostgREST schema cache.)'
    : '';
  return `${code}${msg}${hint}`;
}

export async function getCurrentUserId() {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getUser();
    return data?.user?.id || null;
  } catch {
    return null;
  }
}

// Ensures a public.profiles row exists for the signed-in user (never throws/blocks login)
export async function ensureProfileRow(authUser, fullName = '') {
  if (!supabase || !authUser?.id) return { error: null };
  try {
    const cleanName = String(
      fullName || authUser.user_metadata?.full_name || ''
    )
      .trim()
      .slice(0, 120);
    const cleanEmail = String(authUser.email || '')
      .trim()
      .toLowerCase()
      .slice(0, 254);

    const { error } = await supabase.from('profiles').upsert(
      {
        id: authUser.id,
        email: cleanEmail,
        ...(cleanName ? { full_name: cleanName } : {})
      },
      { onConflict: 'id', ignoreDuplicates: false }
    );
    if (error) {
      console.warn('[FundingAI ensureProfileRow]', error);
    }
    return { error };
  } catch (err) {
    console.warn('[FundingAI ensureProfileRow exception]', err);
    return { error: err };
  }
}

export async function submitInquiry({ fullName, email, topic, message, source = 'website' }) {
  if (!supabase) {
    return { error: new Error('Backend is not configured yet.') };
  }

  const userId = await getCurrentUserId();
  const payload = {
    user_id: userId,
    full_name: String(fullName || '').trim().slice(0, 120),
    email: String(email || '').trim().toLowerCase().slice(0, 254),
    topic: String(topic || 'General').trim().slice(0, 80),
    message: String(message || '').trim().slice(0, 3000),
    source: String(source || 'website').trim().slice(0, 60),
    status: 'new'
  };

  const { error } = await supabase.from('inquiries').insert(payload);
  return { error };
}

// ============================================================================
// Guaranteed Direct Deposit Request Logging (always persists to public.deposit_requests)
// ============================================================================
export async function insertDepositRequestRow({
  userId,
  email,
  amountUsd,
  planId,
  planName,
  asset,
  network,
  networkLabel,
  walletAddress,
  txHash,
  idempotencyKey
}) {
  if (!supabase) {
    return {
      data: null,
      error: { code: 'CLIENT_CONFIG', message: 'Supabase client is not configured.' }
    };
  }

  const cleanTx = txHash ? String(txHash).trim().slice(0, 160) : null;
  const payload = {
    user_id: userId,
    email: String(email || '').trim().toLowerCase().slice(0, 254),
    amount_usd: Number(Number(amountUsd).toFixed(2)),
    plan_id: String(planId || 'starter'),
    plan_name: String(planName || 'Starter'),
    asset: String(asset || 'BSC').slice(0, 16),
    network: String(network || 'BSC').slice(0, 32),
    network_label: String(networkLabel || 'BSC (BNB Smart Chain)').slice(0, 64),
    wallet_address: String(walletAddress || '').slice(0, 128),
    tx_hash: cleanTx || null,
    status: 'pending',
    credited: false,
    idempotency_key: idempotencyKey || null
  };

  const { data, error } = await supabase
    .from('deposit_requests')
    .insert(payload)
    .select(
      'id, user_id, email, amount_usd, plan_id, plan_name, asset, network, network_label, wallet_address, tx_hash, status, credited, verification_expires_at, rejection_reason, reviewed_at, created_at'
    )
    .single();

  if (error) {
    console.error('[FundingAI deposit_requests INSERT failed]', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint
    });
  }

  return { data, error };
}

export async function fetchMyDepositRequests(userId) {
  if (!supabase || !userId) return { data: null, error: null };
  const { data, error } = await supabase
    .from('deposit_requests')
    .select(
      'id, user_id, email, amount_usd, plan_id, plan_name, asset, network, network_label, wallet_address, tx_hash, status, credited, verification_expires_at, rejection_reason, reviewed_at, created_at'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);
  return { data, error };
}

export async function fetchMyWalletRow(userId) {
  if (!supabase || !userId) return { data: null, error: null };
  const { data, error } = await supabase
    .from('wallets')
    .select(
      'principal_balance, realized_profit_balance, bonus_balance, active_plan_id, confirmed_deposits_count, completed_sessions_count, sessions_used_today, cooldown_end_at'
    )
    .eq('user_id', userId)
    .maybeSingle();
  return { data, error };
}

// ============================================================================
// Server-side Double-Entry Ledger & Admin Review RPCs
// ============================================================================
export async function fetchWalletSnapshot() {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('get_wallet_snapshot');
  return { data, error };
}

export async function initFirstLoginBonusRpc() {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('init_first_login_bonus');
  return { data, error };
}

export async function listPendingDepositsAdminRpc() {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('list_pending_deposits_admin');
  return { data, error };
}

export async function approveDepositRpc(depositId) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('approve_deposit', {
    p_deposit_id: depositId
  });
  return { data, error };
}

export async function rejectDepositRpc(depositId, reason = 'Payment not verified') {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('reject_deposit', {
    p_deposit_id: depositId,
    p_reason: reason
  });
  return { data, error };
}

export async function updateWithdrawalStatusAdminRpc(withdrawalId, status) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('update_withdrawal_status_admin', {
    p_withdrawal_id: withdrawalId,
    p_status: status
  });
  return { data, error };
}

export async function startBotSessionRpc() {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('start_bot_session');
  return { data, error };
}

export async function pauseBotSessionRpc({ clientSessionKey, grossPnl, totalFills, seriesJson }) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('pause_bot_session', {
    p_client_session_key: String(clientSessionKey),
    p_gross_pnl: Number(Number(grossPnl || 0).toFixed(2)),
    p_total_fills: Math.max(0, Math.round(totalFills || 0)),
    p_series_json: Array.isArray(seriesJson) ? seriesJson.slice(-120) : []
  });
  return { data, error };
}

export async function resumeBotSessionRpc({ clientSessionKey }) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('resume_bot_session', {
    p_client_session_key: String(clientSessionKey)
  });
  return { data, error };
}

export async function completeBotSessionRpc({ clientSessionKey, grossPnl, totalFills, seriesJson }) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('complete_bot_session', {
    p_client_session_key: String(clientSessionKey),
    p_gross_pnl: Number(Number(grossPnl || 0).toFixed(2)),
    p_total_fills: Math.max(0, Math.round(totalFills || 0)),
    p_series_json: Array.isArray(seriesJson) ? seriesJson.slice(-120) : []
  });
  return { data, error };
}

export async function requestWithdrawalRpc({
  amountUsd,
  asset,
  network,
  networkLabel,
  walletAddress,
  email,
  idempotencyKey
}) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('request_withdrawal', {
    p_amount_usd: Number(Number(amountUsd).toFixed(2)),
    p_asset: String(asset || 'USDT').slice(0, 16),
    p_network: String(network || 'BSC').slice(0, 32),
    p_network_label: String(networkLabel || 'BSC (BNB Smart Chain)').slice(0, 64),
    p_wallet_address: walletAddress ? String(walletAddress).trim().slice(0, 200) : null,
    p_email: email ? String(email).trim().toLowerCase().slice(0, 254) : null,
    p_idempotency_key: idempotencyKey || null
  });
  return { data, error };
}

export async function syncRunningSessionSnapshot({
  clientSessionKey,
  grossPnl,
  feeUsd,
  netPnl,
  totalFills,
  seriesJson
}) {
  if (!supabase || !clientSessionKey) return { error: null };
  const userId = await getCurrentUserId();
  if (!userId) return { error: null };

  const { error } = await supabase
    .from('bot_sessions')
    .update({
      gross_pnl: Number(Number(grossPnl || 0).toFixed(2)),
      fee_usd: Number(Number(feeUsd || 0).toFixed(2)),
      net_pnl: Number(Number(netPnl || 0).toFixed(2)),
      total_fills: Math.max(0, Math.round(totalFills || 0)),
      series_json: Array.isArray(seriesJson) ? seriesJson.slice(-120) : []
    })
    .eq('client_session_key', clientSessionKey)
    .eq('user_id', userId)
    .eq('status', 'running');
  return { error };
}
