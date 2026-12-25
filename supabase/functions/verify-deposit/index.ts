// Supabase Edge Function: verify-deposit
// Verifies incoming on-chain deposit approvals or admin review triggers
// and invokes the idempotent public.approve_deposit RPC using service_role strictly server-side.
//
// Deploy: supabase functions deploy verify-deposit
// Secrets required (set in Supabase Dashboard -> Edge Functions -> Secrets):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   DEPOSIT_WEBHOOK_SECRET   (random 32+ byte secret shared with your chain watcher/webhook)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret'
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const webhookSecret = Deno.env.get('DEPOSIT_WEBHOOK_SECRET');

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Server configuration missing' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // Authorize via webhook secret OR verified admin JWT
    const headerSecret = req.headers.get('x-webhook-secret');
    let authorized = Boolean(webhookSecret && headerSecret && headerSecret === webhookSecret);

    if (!authorized) {
      const authHeader = req.headers.get('Authorization') || '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      if (token) {
        const { data: userData } = await adminClient.auth.getUser(token);
        if (userData?.user?.id) {
          const { data: profile } = await adminClient
            .from('profiles')
            .select('is_admin')
            .eq('id', userData.user.id)
            .single();
          authorized = Boolean(profile?.is_admin);
        }
      }
    }

    if (!authorized) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const body = await req.json();
    const { deposit_id, action = 'approve', reason = 'Payment not verified' } = body || {};

    if (!deposit_id || typeof deposit_id !== 'string') {
      return new Response(JSON.stringify({ error: 'deposit_id is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (action === 'reject') {
      const { data, error } = await adminClient.rpc('reject_deposit', {
        p_deposit_id: deposit_id,
        p_reason: reason
      });
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      return new Response(JSON.stringify({ ok: true, result: data }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Default: atomic idempotent approve_deposit
    const { data, error } = await adminClient.rpc('approve_deposit', {
      p_deposit_id: deposit_id
    });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ ok: true, result: data }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err?.message || err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
