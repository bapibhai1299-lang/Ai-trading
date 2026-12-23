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
        detectSessionInUrl: true
      }
    })
  : null;

function cleanEmail(value) {
  const trimmed = String(value || '').trim().toLowerCase();
  if (!trimmed) return null;
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed) ? trimmed : null;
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

  // Plain insert (no .select()) so anonymous visitors can submit without needing SELECT access
  const { error } = await supabase.from('inquiries').insert(payload);
  return { error };
}

export async function recordDepositRequest({
  amountUsd,
  planId,
  planName,
  asset,
  network,
  networkLabel,
  email
}) {
  if (!supabase) return { error: null };

  const userId = await getCurrentUserId();
  const payload = {
    user_id: userId,
    email: cleanEmail(email),
    amount_usd: Number(Number(amountUsd).toFixed(2)),
    plan_id: planId,
    plan_name: String(planName || '').slice(0, 40),
    asset: String(asset || 'USDT').slice(0, 16),
    network: String(network || 'TRC-20').slice(0, 32),
    network_label: String(networkLabel || 'USDT (TRC-20)').slice(0, 64),
    status: 'pending'
  };

  const { error } = await supabase.from('deposit_requests').insert(payload);
  return { error };
}

export async function recordWithdrawalRequest({
  amountUsd,
  planId,
  asset,
  network,
  networkLabel,
  walletAddress,
  email
}) {
  if (!supabase) return { error: null };

  const userId = await getCurrentUserId();
  const payload = {
    user_id: userId,
    email: cleanEmail(email),
    amount_usd: Number(Number(amountUsd).toFixed(2)),
    plan_id: planId || null,
    asset: String(asset || 'USDT').slice(0, 16),
    network: String(network || 'TRC-20').slice(0, 32),
    network_label: String(networkLabel || 'USDT (TRC-20)').slice(0, 64),
    wallet_address: walletAddress ? String(walletAddress).trim().slice(0, 200) : null,
    status: 'pending'
  };

  const { error } = await supabase.from('withdrawal_requests').insert(payload);
  return { error };
}

export async function recordBotSessionStart({
  clientSessionKey,
  planId,
  planName,
  principalUsd,
  durationSec,
  profitFeePct
}) {
  if (!supabase) return { error: null };

  const userId = await getCurrentUserId();
  const payload = {
    user_id: userId,
    client_session_key: String(clientSessionKey).slice(0, 80),
    plan_id: planId,
    plan_name: String(planName || '').slice(0, 40),
    principal_usd: Number(Number(principalUsd || 0).toFixed(2)),
    duration_sec: Math.max(1, Math.round(durationSec || 60)),
    gross_pnl: 0,
    profit_fee_pct: Number(Number(profitFeePct || 0).toFixed(2)),
    fee_usd: 0,
    net_pnl: 0,
    total_fills: 0,
    status: 'running'
  };

  const { error } = await supabase.from('bot_sessions').insert(payload);
  return { error };
}

export async function recordBotSessionUpdate({
  clientSessionKey,
  grossPnl,
  feeUsd,
  netPnl,
  totalFills,
  status,
  endedAt
}) {
  if (!supabase || !clientSessionKey) return { error: null };

  const userId = await getCurrentUserId();
  // RLS only allows authenticated owners to update existing bot_sessions rows
  if (!userId) return { error: null };

  const updates = {
    gross_pnl: Number(Number(grossPnl || 0).toFixed(2)),
    fee_usd: Number(Number(feeUsd || 0).toFixed(2)),
    net_pnl: Number(Number(netPnl || 0).toFixed(2)),
    total_fills: Math.max(0, Math.round(totalFills || 0)),
    status
  };
  if (endedAt) updates.ended_at = endedAt;

  const { error } = await supabase
    .from('bot_sessions')
    .update(updates)
    .eq('client_session_key', clientSessionKey)
    .eq('user_id', userId);
  return { error };
}
