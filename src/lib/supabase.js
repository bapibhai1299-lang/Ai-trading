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
  return `${window.location.origin}/auth/callback`;
}

export function isEmailVerifiedUser(authUser) {
  if (!authUser) return false;
  return Boolean(authUser.email_confirmed_at || authUser.confirmed_at);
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
// Server-side Double-Entry Ledger & Bonus RPCs (Require Verified Auth Session)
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

export async function depositWithBonusRpc({ amountUsd, asset, network, networkLabel, email }) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('record_deposit_with_bonus', {
    p_amount_usd: Number(Number(amountUsd).toFixed(2)),
    p_asset: String(asset || 'USDT').slice(0, 16),
    p_network: String(network || 'TRC-20').slice(0, 32),
    p_network_label: String(networkLabel || 'USDT (TRC-20)').slice(0, 64),
    p_email: email ? String(email).trim().toLowerCase().slice(0, 254) : null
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
  email
}) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('request_withdrawal', {
    p_amount_usd: Number(Number(amountUsd).toFixed(2)),
    p_asset: String(asset || 'USDT').slice(0, 16),
    p_network: String(network || 'TRC-20').slice(0, 32),
    p_network_label: String(networkLabel || 'USDT (TRC-20)').slice(0, 64),
    p_wallet_address: walletAddress ? String(walletAddress).trim().slice(0, 200) : null,
    p_email: email ? String(email).trim().toLowerCase().slice(0, 254) : null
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
