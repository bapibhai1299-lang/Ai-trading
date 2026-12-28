import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  BOT_PAIRS,
  CRYPTO_NETWORKS,
  INITIAL_ACTIVITY_LOGS,
  MIN_DEPOSIT_USD,
  MIN_WITHDRAW_USD,
  getPlanById,
  getPlanForBalance,
  validateCryptoAddress,
  validateTxHash
} from '../data/fundingData.js';
import {
  supabase,
  ensureProfileRow,
  fetchWalletSnapshot,
  fetchMyDepositRequests,
  fetchMyWalletRow,
  logBackendError,
  initFirstLoginBonusRpc,
  insertDepositRequestRow,
  startBotSessionRpc,
  pauseBotSessionRpc,
  resumeBotSessionRpc,
  completeBotSessionRpc,
  requestWithdrawalRpc,
  syncRunningSessionSnapshot
} from '../lib/supabase.js';

const MAX_SERIES_POINTS = 120;
const BONUS_DURATION_MS = 30 * 60 * 1000;
const BONUS_RATE = 0.15;

function nowTime() {
  return new Date().toTimeString().slice(0, 8);
}

function calcRemainingFromEpoch(endMs, serverOffsetMs = 0) {
  if (!endMs || !Number.isFinite(endMs)) return 0;
  const approxServerNow = Date.now() + serverOffsetMs;
  return Math.max(0, Math.ceil((endMs - approxServerNow) / 1000));
}

function parseSpreadPct(str) {
  const n = parseFloat(String(str || '0').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0.65;
}

function buildAnchorPoint(durationSec) {
  return {
    id: `pt-start-${Date.now()}`,
    timestamp: Date.now(),
    time: nowTime(),
    elapsedSec: 0,
    remainingSec: durationSec,
    open: 0,
    high: 0,
    low: 0,
    close: 0,
    cumulativePnl: 0,
    tradePnl: 0,
    spreadPct: 0,
    pair: 'START',
    route: 'Session Opened',
    isAnchor: true
  };
}

function computeSeriesMeta(series, durationSec, feePct, planName) {
  const fills = (series || []).filter((pt) => !pt.isAnchor);
  const totalFills = fills.length;
  const winCount = fills.filter((pt) => pt.tradePnl >= 0).length;
  const worstTrade = totalFills ? Math.min(...fills.map((pt) => pt.tradePnl)) : 0;
  const avgSpread = totalFills
    ? Number((fills.reduce((sum, pt) => sum + (pt.spreadPct || 0), 0) / totalFills).toFixed(2))
    : 0;
  const grossPnl = totalFills ? fills[fills.length - 1].cumulativePnl : 0;
  const fee = grossPnl > 0 ? Number(((grossPnl * feePct) / 100).toFixed(2)) : 0;
  const netPnl = Number((grossPnl - fee).toFixed(2));

  return {
    totalFills,
    winCount,
    worstTrade: Number(worstTrade.toFixed(2)),
    avgSpread,
    grossPnl: Number(grossPnl.toFixed(2)),
    fee,
    netPnl,
    elapsedSec: durationSec || 0,
    durationSec: durationSec || 0,
    planName: planName || 'Starter',
    feePct: feePct || 0,
    completedAt: nowTime()
  };
}

function formatUserObject(authUser) {
  if (!authUser) return null;
  const metaName = authUser.user_metadata?.full_name || '';
  const fallback = (authUser.email || '').split('@')[0].replace(/[._-]/g, ' ');
  const displayName = (metaName || fallback || 'Trader').trim();
  return {
    id: authUser.id,
    name: displayName.charAt(0).toUpperCase() + displayName.slice(1),
    email: authUser.email || '',
    emailConfirmedAt: authUser.email_confirmed_at || authUser.confirmed_at || null
  };
}

function createEmptyLedgerState() {
  return {
    isAdmin: false,
    principalBalance: 0,
    realizedProfitBalance: 0,
    bonusBalance: 0,
    activePlanId: null,
    confirmedDepositsCount: 0,
    completedSessionsCount: 0,
    sessionsUsedToday: 0,
    botStatus: 'idle', // 'idle' | 'running' | 'paused' | 'cooldown'
    activeSessionKey: null,
    sessionEndTimestamp: null,
    cooldownEndTimestamp: null,
    sessionRemainingSec: 0,
    sessionDurationSec: 0,
    sessionPnl: 0, // Gross unrealized P&L for the current session
    sessionTrades: 0,
    sessionSeries: [],
    lastSessionMeta: null,
    cooldownRemainingSec: 0,
    activityLogs: INITIAL_ACTIVITY_LOGS,
    ledgerEntries: [],
    depositRequests: [],
    withdrawalRequests: [],
    firstLoginAt: null,
    bonusOfferSeenAt: null,
    bonusExpiresAt: null,
    firstLoginBonusClaimedAt: null,
    thanksBannerDismissed: false
  };
}

function userCacheKey(userId) {
  return `funding_ai_ui_cache_v4_${userId}`;
}

function loadUserCache(userId) {
  if (!userId) return null;
  try {
    const raw = window.localStorage.getItem(userCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      ...createEmptyLedgerState(),
      ...parsed,
      // Never trust cached client-side admin privilege
      isAdmin: false,
      sessionSeries: Array.isArray(parsed.sessionSeries)
        ? parsed.sessionSeries.slice(-MAX_SERIES_POINTS)
        : [],
      activityLogs:
        Array.isArray(parsed.activityLogs) && parsed.activityLogs.length
          ? parsed.activityLogs.slice(0, 40)
          : INITIAL_ACTIVITY_LOGS,
      ledgerEntries: Array.isArray(parsed.ledgerEntries)
        ? parsed.ledgerEntries.slice(0, 40)
        : [],
      depositRequests: Array.isArray(parsed.depositRequests)
        ? parsed.depositRequests.slice(0, 20)
        : [],
      withdrawalRequests: Array.isArray(parsed.withdrawalRequests)
        ? parsed.withdrawalRequests.slice(0, 20)
        : []
    };
  } catch {
    return null;
  }
}

function saveUserCache(userId, ledgerState) {
  if (!userId) return;
  try {
    const { isAdmin: _ignored, ...safeState } = ledgerState;
    window.localStorage.setItem(userCacheKey(userId), JSON.stringify(safeState));
  } catch {
    // ignore storage errors
  }
}

function isMissingRpcError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

// Pure double-entry settlement helper (used for exact math parity if RPCs are not migrated yet)
function applySessionSettlement(prev) {
  const plan = getPlanById(prev.activePlanId) || getPlanForBalance(prev.principalBalance);
  if (!plan) {
    return {
      ...prev,
      botStatus: 'idle',
      activeSessionKey: null,
      sessionEndTimestamp: null,
      sessionRemainingSec: 0,
      sessionDurationSec: 0,
      sessionPnl: 0,
      sessionTrades: 0
    };
  }

  const gross = Number((prev.sessionPnl || 0).toFixed(2));
  const fee = gross > 0 ? Number(((gross * plan.profitFeePct) / 100).toFixed(2)) : 0;
  const net = Number((gross - fee).toFixed(2));

  let nextPrincipal = prev.principalBalance;
  let nextProfit = prev.realizedProfitBalance;
  const nextEntries = [];
  const t = nowTime();

  if (net > 0) {
    nextProfit = Number((nextProfit + net).toFixed(2));
    nextEntries.push({
      id: `le-sp-${Date.now()}`,
      entry_type: 'session_profit',
      bucket: 'realized_profit',
      direction: 'credit',
      amount: net,
      signed_amount: net,
      balance_after_principal: nextPrincipal,
      balance_after_profit: nextProfit,
      balance_after_bonus: prev.bonusBalance,
      note: `${plan.name} session net profit after ${plan.profitFeePct}% fee`,
      created_at: new Date().toISOString()
    });
  } else if (net < 0) {
    const absLoss = Math.abs(net);
    const fromProfit = Math.min(absLoss, nextProfit);
    const fromPrincipal = Math.min(Number((absLoss - fromProfit).toFixed(2)), nextPrincipal);
    nextProfit = Number((nextProfit - fromProfit).toFixed(2));
    nextPrincipal = Number((nextPrincipal - fromPrincipal).toFixed(2));
    if (fromProfit > 0) {
      nextEntries.push({
        id: `le-slp-${Date.now()}`,
        entry_type: 'session_loss',
        bucket: 'realized_profit',
        direction: 'debit',
        amount: fromProfit,
        signed_amount: -fromProfit,
        balance_after_principal: nextPrincipal,
        balance_after_profit: nextProfit,
        balance_after_bonus: prev.bonusBalance,
        note: `${plan.name} session loss (from realized profit)`,
        created_at: new Date().toISOString()
      });
    }
    if (fromPrincipal > 0) {
      nextEntries.push({
        id: `le-slc-${Date.now() + 1}`,
        entry_type: 'session_loss',
        bucket: 'principal',
        direction: 'debit',
        amount: fromPrincipal,
        signed_amount: -fromPrincipal,
        balance_after_principal: nextPrincipal,
        balance_after_profit: nextProfit,
        balance_after_bonus: prev.bonusBalance,
        note: `${plan.name} session loss (from principal)`,
        created_at: new Date().toISOString()
      });
    }
  }

  const nextPlan = getPlanForBalance(nextPrincipal);
  const cooldownSec = plan.pauseHours * 3600;
  const metaSnapshot = {
    ...computeSeriesMeta(
      prev.sessionSeries,
      prev.sessionDurationSec || plan.sessionMinutes * 60,
      plan.profitFeePct,
      plan.name
    ),
    grossPnl: gross,
    fee,
    netPnl: net
  };

  const logEntry = {
    id: `done-${Date.now()}`,
    time: t,
    pair: 'SESSION',
    route: `${plan.name} Complete`,
    spread: `${plan.profitFeePct}% fee`,
    note:
      net >= 0
        ? `Net +$${net.toFixed(2)} credited to Realized Profit · Cooldown ${plan.pauseHours}h`
        : `Session closed at -$${Math.abs(net).toFixed(2)} · Cooldown ${plan.pauseHours}h`,
    pnl: net,
    positive: net >= 0,
    type: 'session'
  };

  return {
    ...prev,
    principalBalance: nextPrincipal,
    realizedProfitBalance: nextProfit,
    activePlanId: nextPlan?.id || prev.activePlanId,
    completedSessionsCount: prev.completedSessionsCount + 1,
    botStatus: 'cooldown',
    activeSessionKey: null,
    sessionEndTimestamp: null,
    sessionRemainingSec: 0,
    sessionDurationSec: 0,
    sessionPnl: 0,
    sessionTrades: 0,
    lastSessionMeta: metaSnapshot,
    cooldownEndTimestamp: Date.now() + cooldownSec * 1000,
    cooldownRemainingSec: cooldownSec,
    ledgerEntries: [...nextEntries, ...(prev.ledgerEntries || [])].slice(0, 40),
    activityLogs: [logEntry, ...(prev.activityLogs || [])].slice(0, 40)
  };
}

const FundingContext = createContext(null);

export function FundingProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [ledger, setLedger] = useState(createEmptyLedgerState);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [rpcReady, setRpcReady] = useState(true);
  const [bonusRemainingSec, setBonusRemainingSec] = useState(0);
  const [authModal, setAuthModal] = useState(null); // null | 'login' | 'signup'
  const [depositModal, setDepositModal] = useState({ open: false, presetAmount: MIN_DEPOSIT_USD });
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [infoModal, setInfoModal] = useState({ open: false, key: null });
  const [toast, setToast] = useState(null);
  const [lastTick, setLastTick] = useState({ id: 0, dir: null, delta: 0 });
  const prevEquityRef = useRef(null);
  const toastTimerRef = useRef(null);
  const completingRef = useRef(false);
  const lastSyncRef = useRef(0);

  const isSignedIn = Boolean(user);

  const showToast = useCallback((message, tone = 'emerald') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3800);
  }, []);

  // Apply authoritative DB snapshot from RPCs into React state
  const hydrateFromSnapshot = useCallback((snapshot) => {
    if (!snapshot) return;
    if (snapshot.server_now) {
      const serverTs = Date.parse(snapshot.server_now);
      if (Number.isFinite(serverTs)) {
        setServerOffsetMs(serverTs - Date.now());
      }
    }

    const active = snapshot.active_session || null;
    const lastCompleted = snapshot.last_completed_session || null;
    const cooldownEndMs = snapshot.cooldown_end_at ? Date.parse(snapshot.cooldown_end_at) : null;
    const offset = snapshot.server_now ? Date.parse(snapshot.server_now) - Date.now() : 0;

    let botStatus = 'idle';
    let sessionEndTimestamp = null;
    let sessionRemainingSec = 0;
    let sessionDurationSec = 0;
    let sessionPnl = 0;
    let sessionTrades = 0;
    let activeSessionKey = null;
    let sessionSeries = [];
    let lastSessionMeta = null;
    let cooldownRemainingSec = 0;

    if (active) {
      activeSessionKey = active.client_session_key;
      sessionDurationSec = Number(active.duration_sec || 0);
      sessionPnl = Number(active.gross_pnl || 0);
      sessionTrades = Number(active.total_fills || 0);
      sessionSeries = Array.isArray(active.series_json)
        ? active.series_json.slice(-MAX_SERIES_POINTS)
        : [];
      if (active.status === 'running') {
        botStatus = 'running';
        sessionEndTimestamp = active.session_end_at ? Date.parse(active.session_end_at) : null;
        sessionRemainingSec = calcRemainingFromEpoch(sessionEndTimestamp, offset);
      } else {
        botStatus = 'paused';
        sessionRemainingSec = Number(active.remaining_sec || 0);
      }
    } else if (cooldownEndMs && calcRemainingFromEpoch(cooldownEndMs, offset) > 0) {
      botStatus = 'cooldown';
      cooldownRemainingSec = calcRemainingFromEpoch(cooldownEndMs, offset);
    }

    if (!active && lastCompleted) {
      sessionSeries = Array.isArray(lastCompleted.series_json)
        ? lastCompleted.series_json.slice(-MAX_SERIES_POINTS)
        : [];
      lastSessionMeta = {
        ...computeSeriesMeta(
          sessionSeries,
          Number(lastCompleted.duration_sec || 0),
          Number(lastCompleted.profit_fee_pct || 0),
          lastCompleted.plan_name
        ),
        grossPnl: Number(lastCompleted.gross_pnl || 0),
        fee: Number(lastCompleted.fee_usd || 0),
        netPnl: Number(lastCompleted.net_pnl || 0)
      };
    }

    const bonus = snapshot.bonus || {};
    const ledgerEntries = Array.isArray(snapshot.ledger_entries) ? snapshot.ledger_entries : [];
    const depositRequests = Array.isArray(snapshot.deposit_requests)
      ? snapshot.deposit_requests
      : [];
    const withdrawalRequests = Array.isArray(snapshot.withdrawal_requests)
      ? snapshot.withdrawal_requests
      : [];

    setLedger((prev) => ({
      ...prev,
      isAdmin: Boolean(snapshot.is_admin),
      principalBalance: Number(snapshot.principal_balance || 0),
      realizedProfitBalance: Number(snapshot.realized_profit_balance || 0),
      bonusBalance: Number(snapshot.bonus_balance || 0),
      activePlanId: snapshot.active_plan_id || null,
      confirmedDepositsCount: Number(snapshot.confirmed_deposits_count || 0),
      completedSessionsCount: Number(snapshot.completed_sessions_count || 0),
      sessionsUsedToday: Number(snapshot.sessions_used_today || 0),
      botStatus,
      activeSessionKey,
      sessionEndTimestamp,
      sessionRemainingSec,
      sessionDurationSec,
      sessionPnl,
      sessionTrades,
      sessionSeries: sessionSeries.length > 0 ? sessionSeries : prev.sessionSeries,
      lastSessionMeta: lastSessionMeta || prev.lastSessionMeta,
      cooldownEndTimestamp: botStatus === 'cooldown' ? cooldownEndMs : null,
      cooldownRemainingSec,
      ledgerEntries,
      depositRequests,
      withdrawalRequests,
      firstLoginAt: bonus.first_login_at || prev.firstLoginAt,
      bonusOfferSeenAt: bonus.bonus_offer_seen_at || prev.bonusOfferSeenAt,
      bonusExpiresAt: bonus.bonus_expires_at || prev.bonusExpiresAt,
      firstLoginBonusClaimedAt: bonus.first_login_bonus_claimed_at || prev.firstLoginBonusClaimedAt
    }));
  }, []);

  const refreshSnapshot = useCallback(async () => {
    if (!supabase || !user?.id) return { ok: false };
    const { data: snap, error } = await fetchWalletSnapshot();
    if (!error && snap) {
      setRpcReady(true);
      hydrateFromSnapshot(snap);
      return { ok: true, snapshot: snap };
    }

    if (error && isMissingRpcError(error)) {
      setRpcReady(false);
    }

    // Direct table fallback so manual Supabase Table Editor approvals always sync to UI
    const [{ data: walletRow, error: wErr }, { data: depRows, error: dErr }] = await Promise.all([
      fetchMyWalletRow(user.id),
      fetchMyDepositRequests(user.id)
    ]);

    if (walletRow || Array.isArray(depRows)) {
      setLedger((prev) => ({
        ...prev,
        ...(walletRow
          ? {
              principalBalance: Number(walletRow.principal_balance || 0),
              realizedProfitBalance: Number(walletRow.realized_profit_balance || 0),
              bonusBalance: Number(walletRow.bonus_balance || 0),
              activePlanId: walletRow.active_plan_id || null,
              confirmedDepositsCount: Number(walletRow.confirmed_deposits_count || 0),
              completedSessionsCount: Number(walletRow.completed_sessions_count || 0),
              sessionsUsedToday: Number(walletRow.sessions_used_today || 0)
            }
          : {}),
        ...(Array.isArray(depRows) ? { depositRequests: depRows } : {})
      }));
      return { ok: true };
    }

    return { ok: false, error: error || wErr || dErr };
  }, [hydrateFromSnapshot, user?.id]);

  // Load signed-in user's ledger & initialize one-time 30-min bonus window (frictionless)
  const loadUserAccount = useCallback(
    async (signedUser) => {
      if (!signedUser?.id) return;

      const cached = loadUserCache(signedUser.id);
      if (cached) {
        setLedger(cached);
      } else {
        setLedger(createEmptyLedgerState());
      }

      if (!supabase) return;

      await ensureProfileRow(signedUser);

      const { data: snap, error: snapErr } = await fetchWalletSnapshot();
      if (snapErr) {
        if (isMissingRpcError(snapErr)) {
          setRpcReady(false);
        }
        // Still load direct wallets & deposit_requests so real rows always display
        const [{ data: walletRow }, { data: depRows }] = await Promise.all([
          fetchMyWalletRow(signedUser.id),
          fetchMyDepositRequests(signedUser.id)
        ]);
        setLedger((prev) => {
          const next = {
            ...prev,
            ...(walletRow
              ? {
                  principalBalance: Number(walletRow.principal_balance || 0),
                  realizedProfitBalance: Number(walletRow.realized_profit_balance || 0),
                  bonusBalance: Number(walletRow.bonus_balance || 0),
                  activePlanId: walletRow.active_plan_id || null,
                  confirmedDepositsCount: Number(walletRow.confirmed_deposits_count || 0),
                  completedSessionsCount: Number(walletRow.completed_sessions_count || 0),
                  sessionsUsedToday: Number(walletRow.sessions_used_today || 0)
                }
              : {}),
            ...(Array.isArray(depRows) ? { depositRequests: depRows } : {})
          };
          if (!next.firstLoginBonusClaimedAt && !next.bonusOfferSeenAt) {
            const nowIso = new Date().toISOString();
            const expIso = new Date(Date.now() + BONUS_DURATION_MS).toISOString();
            next.firstLoginAt = nowIso;
            next.bonusOfferSeenAt = nowIso;
            next.bonusExpiresAt = expIso;
          }
          return next;
        });
        return;
      }

      setRpcReady(true);
      hydrateFromSnapshot(snap);

      // Trigger one-time 30-minute 15% first-login bonus if never seen and never claimed
      const b = snap?.bonus || {};
      if (!b.first_login_bonus_claimed_at && !b.bonus_offer_seen_at) {
        const { data: bonusRes } = await initFirstLoginBonusRpc();
        if (bonusRes) {
          if (bonusRes.server_now) {
            setServerOffsetMs(Date.parse(bonusRes.server_now) - Date.now());
          }
          setLedger((prev) => ({
            ...prev,
            firstLoginAt: bonusRes.first_login_at,
            bonusOfferSeenAt: bonusRes.bonus_offer_seen_at,
            bonusExpiresAt: bonusRes.bonus_expires_at,
            firstLoginBonusClaimedAt: bonusRes.first_login_bonus_claimed_at
          }));
        }
      }
    },
    [hydrateFromSnapshot]
  );

  // Real Supabase Auth Session Listener + /auth/callback handling (frictionless)
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let active = true;

    const handleAuthUser = async (authUser) => {
      if (!active) return;
      if (!authUser) {
        setUser(null);
        setLedger(createEmptyLedgerState());
        return;
      }
      const formatted = formatUserObject(authUser);
      setUser(formatted);
      await loadUserAccount(formatted);
    };

    const bootstrapAuth = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        if (code) {
          await supabase.auth.exchangeCodeForSession(code).catch(() => {});
          window.history.replaceState({}, document.title, '/');
        } else if (window.location.pathname === '/auth/callback') {
          window.history.replaceState({}, document.title, '/');
        }

        const { data } = await supabase.auth.getSession();
        await handleAuthUser(data?.session?.user || null);
        if (data?.session?.user && (code || window.location.hash.includes('access_token='))) {
          window.history.replaceState({}, document.title, '/');
          showToast('Welcome to Funding AI!', 'emerald');
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    bootstrapAuth();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setLedger(createEmptyLedgerState());
        setAdminModalOpen(false);
        return;
      }
      if (session?.user) {
        handleAuthUser(session.user);
        if (event === 'SIGNED_IN') {
          setAuthModal(null);
        }
      }
    });

    return () => {
      active = false;
      sub?.subscription?.unsubscribe();
    };
  }, [loadUserAccount, showToast]);

  // Persist per-user UI cache (chart candles & thanks dismissal) — never caches admin flag
  useEffect(() => {
    if (isSignedIn && user?.id) {
      saveUserCache(user.id, ledger);
    }
  }, [isSignedIn, user?.id, ledger]);

  // Gently poll snapshot while a user has a pending deposit so admin/webhook approval reflects automatically
  const hasPendingDeposit = useMemo(
    () => (ledger.depositRequests || []).some((d) => d.status === 'pending'),
    [ledger.depositRequests]
  );

  useEffect(() => {
    if (!isSignedIn || !hasPendingDeposit) return undefined;
    const poller = setInterval(() => {
      refreshSnapshot();
    }, 15000);
    return () => clearInterval(poller);
  }, [isSignedIn, hasPendingDeposit, refreshSnapshot]);

  const activePlan = useMemo(
    () => getPlanById(ledger.activePlanId) || getPlanForBalance(ledger.principalBalance),
    [ledger.activePlanId, ledger.principalBalance]
  );

  const pendingDeposit = useMemo(
    () => (ledger.depositRequests || []).find((d) => d.status === 'pending') || null,
    [ledger.depositRequests]
  );

  // Canonical Double-Entry Equity Formulas
  const profitFeePct = activePlan?.profitFeePct ?? 0;
  const isSessionOpen = ledger.botStatus === 'running' || ledger.botStatus === 'paused';

  const sessionFeeEstimate = useMemo(() => {
    if (!isSessionOpen || ledger.sessionPnl <= 0) return 0;
    return Number(((ledger.sessionPnl * profitFeePct) / 100).toFixed(2));
  }, [isSessionOpen, ledger.sessionPnl, profitFeePct]);

  const activeSessionUnrealizedPnl = useMemo(() => {
    if (!isSessionOpen) return 0;
    return Number((ledger.sessionPnl - sessionFeeEstimate).toFixed(2));
  }, [isSessionOpen, ledger.sessionPnl, sessionFeeEstimate]);

  const availableToWithdraw = useMemo(
    () => Number(Math.max(0, ledger.principalBalance + ledger.realizedProfitBalance).toFixed(2)),
    [ledger.principalBalance, ledger.realizedProfitBalance]
  );

  const totalEquity = useMemo(
    () =>
      Number(
        Math.max(
          0,
          ledger.principalBalance +
            ledger.realizedProfitBalance +
            ledger.bonusBalance +
            activeSessionUnrealizedPnl
        ).toFixed(2)
      ),
    [
      ledger.principalBalance,
      ledger.realizedProfitBalance,
      ledger.bonusBalance,
      activeSessionUnrealizedPnl
    ]
  );

  const hasStartedOrDeposited = useMemo(
    () =>
      Boolean(
        ledger.confirmedDepositsCount > 0 ||
          ledger.completedSessionsCount > 0 ||
          ledger.botStatus === 'running' ||
          ledger.botStatus === 'paused' ||
          ledger.activeSessionKey !== null
      ),
    [
      ledger.confirmedDepositsCount,
      ledger.completedSessionsCount,
      ledger.botStatus,
      ledger.activeSessionKey
    ]
  );

  // One-time 30-minute 15% first-time login bonus countdown tick (server-anchored)
  useEffect(() => {
    if (!isSignedIn || ledger.firstLoginBonusClaimedAt || !ledger.bonusExpiresAt) {
      setBonusRemainingSec(0);
      return undefined;
    }

    const expMs = Date.parse(ledger.bonusExpiresAt);
    const updateBonusClock = () => {
      setBonusRemainingSec(calcRemainingFromEpoch(expMs, serverOffsetMs));
    };

    updateBonusClock();
    const timer = setInterval(updateBonusClock, 1000);
    return () => clearInterval(timer);
  }, [isSignedIn, ledger.firstLoginBonusClaimedAt, ledger.bonusExpiresAt, serverOffsetMs]);

  const isBonusOfferActive = Boolean(
    isSignedIn &&
      !ledger.firstLoginBonusClaimedAt &&
      ledger.bonusExpiresAt &&
      bonusRemainingSec > 0
  );

  // Flash Navbar pill on equity ticks
  useEffect(() => {
    if (prevEquityRef.current === null) {
      prevEquityRef.current = totalEquity;
      return;
    }
    const delta = Number((totalEquity - prevEquityRef.current).toFixed(2));
    if (Math.abs(delta) >= 0.01) {
      setLastTick({ id: Date.now(), dir: delta > 0 ? 'up' : 'down', delta });
    }
    prevEquityRef.current = totalEquity;
  }, [totalEquity]);

  const scrollToSection = useCallback((selector) => {
    const id = selector.replace(/^#/, '');
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // Require signed-in session (frictionless — no blocking verification wall)
  const requireAuth = useCallback(() => {
    if (!user) {
      setAuthModal('login');
      showToast('Please sign in or create an account to continue.', 'amber');
      return false;
    }
    return true;
  }, [showToast, user]);

  // Real-time epoch-locked countdown ticker for running session & cooldown
  useEffect(() => {
    if (ledger.botStatus !== 'running' && ledger.botStatus !== 'cooldown') {
      return undefined;
    }

    const syncClock = async () => {
      if (ledger.botStatus === 'running') {
        const remaining = calcRemainingFromEpoch(ledger.sessionEndTimestamp, serverOffsetMs);
        if (remaining <= 0 && !completingRef.current) {
          completingRef.current = true;
          try {
            if (rpcReady && isSignedIn && ledger.activeSessionKey) {
              const { data: snap, error } = await completeBotSessionRpc({
                clientSessionKey: ledger.activeSessionKey,
                grossPnl: ledger.sessionPnl,
                totalFills: ledger.sessionTrades,
                seriesJson: ledger.sessionSeries
              });
              if (!error && snap) {
                hydrateFromSnapshot(snap);
                showToast('Session completed! Net profit credited to your balance.', 'emerald');
                return;
              }
            }
            setLedger((prev) => applySessionSettlement(prev));
            showToast('Session completed! Net profit credited to your balance.', 'emerald');
          } finally {
            completingRef.current = false;
          }
          return;
        }
        setLedger((prev) =>
          prev.sessionRemainingSec === remaining
            ? prev
            : { ...prev, sessionRemainingSec: remaining }
        );
      }

      if (ledger.botStatus === 'cooldown') {
        const remCool = calcRemainingFromEpoch(ledger.cooldownEndTimestamp, serverOffsetMs);
        if (remCool <= 0) {
          setLedger((prev) => ({
            ...prev,
            botStatus: 'idle',
            cooldownEndTimestamp: null,
            cooldownRemainingSec: 0,
            activityLogs: [
              {
                id: `cool-${Date.now()}`,
                time: nowTime(),
                pair: 'SYSTEM',
                route: 'Cooldown Ended',
                spread: 'Ready',
                note: 'Cooldown finished. You may start your next AI session.',
                pnl: 0,
                positive: true,
                type: 'info'
              },
              ...prev.activityLogs
            ].slice(0, 40)
          }));
          return;
        }
        setLedger((prev) =>
          prev.cooldownRemainingSec === remCool
            ? prev
            : { ...prev, cooldownRemainingSec: remCool }
        );
      }
    };

    const timer = setInterval(syncClock, 1000);
    const onVisible = () => {
      if (!document.hidden) syncClock();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [
    ledger.botStatus,
    ledger.sessionEndTimestamp,
    ledger.cooldownEndTimestamp,
    ledger.activeSessionKey,
    ledger.sessionPnl,
    ledger.sessionTrades,
    ledger.sessionSeries,
    serverOffsetMs,
    rpcReady,
    isSignedIn,
    hydrateFromSnapshot,
    showToast
  ]);

  // Live telemetry ticks while running
  useEffect(() => {
    if (ledger.botStatus !== 'running') return undefined;

    const tick = setInterval(() => {
      setLedger((prev) => {
        if (prev.botStatus !== 'running') return prev;
        const plan = getPlanById(prev.activePlanId) || getPlanForBalance(prev.principalBalance);
        if (!plan) return prev;

        const remaining = calcRemainingFromEpoch(prev.sessionEndTimestamp, serverOffsetMs);
        if (remaining <= 0) return prev;

        const pick = BOT_PAIRS[Math.floor(Math.random() * BOT_PAIRS.length)];
        const isWin = Math.random() > 0.22;
        const notional = Math.max(4, prev.principalBalance * (plan.dailyAllocationPct / 100) * 0.22);
        const pctMove = isWin
          ? 0.0045 + Math.random() * 0.0095
          : -(0.002 + Math.random() * 0.0048);
        const delta = Number((notional * pctMove).toFixed(2));
        const openPnl = Number(prev.sessionPnl.toFixed(2));
        const closePnl = Number((openPnl + delta).toFixed(2));
        const spreadNum = parseSpreadPct(pick.spread);
        const wickUp = Math.max(openPnl, closePnl) + Math.abs(delta) * (0.15 + Math.random() * 0.35);
        const wickDn = Math.min(openPnl, closePnl) - Math.abs(delta) * (0.12 + Math.random() * 0.28);
        const ts = Date.now();
        const t = nowTime();
        const durationSec = prev.sessionDurationSec || plan.sessionMinutes * 60;
        const elapsedSec = Math.max(0, durationSec - remaining);

        const point = {
          id: `pt-${ts}-${Math.floor(Math.random() * 999)}`,
          timestamp: ts,
          time: t,
          elapsedSec,
          remainingSec: remaining,
          open: openPnl,
          high: Number(wickUp.toFixed(2)),
          low: Number(wickDn.toFixed(2)),
          close: closePnl,
          cumulativePnl: closePnl,
          tradePnl: delta,
          spreadPct: spreadNum,
          pair: pick.pair,
          route: `${pick.buy} → ${pick.sell}`
        };

        const entry = {
          id: `log-${ts}-${Math.floor(Math.random() * 999)}`,
          time: t,
          pair: pick.pair,
          route: `${pick.buy} → ${pick.sell}`,
          spread: pick.spread,
          note: isWin ? pick.note : 'Slippage guard closed flat/small loss',
          pnl: delta,
          positive: delta >= 0,
          type: 'trade'
        };

        const nextSeries =
          prev.sessionSeries && prev.sessionSeries.length > 0
            ? [...prev.sessionSeries, point].slice(-MAX_SERIES_POINTS)
            : [buildAnchorPoint(durationSec), point];

        if (rpcReady && prev.activeSessionKey && ts - lastSyncRef.current > 12000) {
          lastSyncRef.current = ts;
          const fee = closePnl > 0 ? Number(((closePnl * plan.profitFeePct) / 100).toFixed(2)) : 0;
          syncRunningSessionSnapshot({
            clientSessionKey: prev.activeSessionKey,
            grossPnl: closePnl,
            feeUsd: fee,
            netPnl: Number((closePnl - fee).toFixed(2)),
            totalFills: prev.sessionTrades + 1,
            seriesJson: nextSeries
          }).catch(() => {});
        }

        return {
          ...prev,
          sessionRemainingSec: remaining,
          sessionPnl: closePnl,
          sessionTrades: prev.sessionTrades + 1,
          sessionSeries: nextSeries,
          activityLogs: [entry, ...prev.activityLogs].slice(0, 40)
        };
      });
    }, 3000);

    return () => clearInterval(tick);
  }, [ledger.botStatus, serverOffsetMs, rpcReady]);

  // Modal Triggers
  const openDepositModal = useCallback(
    (presetAmount = MIN_DEPOSIT_USD) => {
      if (!requireAuth()) return;
      const safePreset = Number(presetAmount) >= MIN_DEPOSIT_USD ? Number(presetAmount) : MIN_DEPOSIT_USD;
      setDepositModal({ open: true, presetAmount: safePreset });
    },
    [requireAuth]
  );

  const closeDepositModal = useCallback(() => {
    setDepositModal((prev) => ({ ...prev, open: false }));
  }, []);

  const openWithdrawModal = useCallback(() => {
    if (!requireAuth()) return;
    setWithdrawModalOpen(true);
  }, [requireAuth]);

  const closeWithdrawModal = useCallback(() => setWithdrawModalOpen(false), []);
  const openCompareModal = useCallback(() => setCompareModalOpen(true), []);
  const closeCompareModal = useCallback(() => setCompareModalOpen(false), []);
  const openAdminModal = useCallback(() => {
    if (!ledger.isAdmin) return;
    setAdminModalOpen(true);
  }, [ledger.isAdmin]);
  const closeAdminModal = useCallback(() => setAdminModalOpen(false), []);
  const openInfoModal = useCallback((key) => setInfoModal({ open: true, key }), []);
  const closeInfoModal = useCallback(() => setInfoModal({ open: false, key: null }), []);

  const openAuthModal = useCallback((mode = 'login') => {
    setAuthModal(mode === 'signup' ? 'signup' : 'login');
  }, []);
  const closeAuthModal = useCallback(() => setAuthModal(null), []);

  const dismissThanksBanner = useCallback(() => {
    setLedger((prev) => ({ ...prev, thanksBannerDismissed: true }));
  }, []);

  // Guaranteed direct INSERT into public.deposit_requests (status = 'pending', credited = false).
  // NEVER fakes a PENDING countdown or local success if the Supabase insert fails!
  const submitPendingDeposit = useCallback(
    async ({ amount, networkId = 'bsc', txHash = '', idempotencyKey = null }) => {
      if (!requireAuth()) return { ok: false, error: 'Please sign in before submitting a deposit request.' };

      const cleanAmt = Number(Number(amount).toFixed(2));
      if (!Number.isFinite(cleanAmt) || cleanAmt < MIN_DEPOSIT_USD) {
        const msg = `Minimum deposit is $${MIN_DEPOSIT_USD} to open the Starter plan.`;
        showToast(msg, 'rose');
        return { ok: false, error: msg };
      }

      const net = CRYPTO_NETWORKS.find((n) => n.id === networkId) || CRYPTO_NETWORKS[0];
      const cleanTx = String(txHash || '').trim();
      const txCheck = validateTxHash(net.id, cleanTx, net.address);
      if (!txCheck.valid) {
        showToast(txCheck.message, 'amber');
        return { ok: false, error: txCheck.message };
      }

      const targetPlan = getPlanForBalance(ledger.principalBalance + cleanAmt);
      const key =
        idempotencyKey ||
        `dep_${user.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const { data: createdRow, error } = await insertDepositRequestRow({
        userId: user.id,
        email: user.email,
        amountUsd: cleanAmt,
        planId: targetPlan?.id || 'starter',
        planName: targetPlan?.name || 'Starter',
        asset: net.symbol,
        network: net.symbol,
        networkLabel: net.label,
        walletAddress: net.address,
        txHash: cleanTx || null,
        idempotencyKey: key
      });

      if (error || !createdRow) {
        if (error) {
          logBackendError('submitPendingDeposit', error);
        }
        const friendlyMsg =
          'Could not submit your deposit request right now. Please try again in a moment or contact support.';
        showToast(friendlyMsg, 'rose');
        return { ok: false, error: friendlyMsg };
      }

      setLedger((prev) => ({
        ...prev,
        depositRequests: [
          createdRow,
          ...(prev.depositRequests || []).filter((r) => r.id !== createdRow.id)
        ].slice(0, 20),
        activityLogs: [
          {
            id: `dep-pending-${createdRow.id}`,
            time: nowTime(),
            pair: 'DEPOSIT',
            route: net.label,
            spread: 'Pending review',
            note: `$${cleanAmt.toLocaleString('en-US')} deposit request submitted for review${
              cleanTx ? ` · ${cleanTx.slice(0, 12)}...` : ''
            }`,
            pnl: 0,
            positive: true,
            type: 'info'
          },
          ...prev.activityLogs
        ].slice(0, 40)
      }));

      showToast('Deposit request saved! Pending admin review (5-min window).', 'cyan');
      return { ok: true, deposit: createdRow };
    },
    [ledger.principalBalance, requireAuth, showToast, user]
  );

  // Start Bot Session
  const startNewSession = useCallback(async () => {
    if (!requireAuth()) return;
    if (rpcReady) {
      const { data: snap, error } = await startBotSessionRpc();
      if (!error && snap) {
        hydrateFromSnapshot(snap);
        showToast('AI Bot session started.', 'emerald');
        return;
      }
      if (!isMissingRpcError(error)) {
        logBackendError('startNewSession', error);
        showToast('Could not start your session right now. Please try again in a moment.', 'amber');
        return;
      }
      setRpcReady(false);
    }

    setLedger((prev) => {
      const plan = getPlanById(prev.activePlanId) || getPlanForBalance(prev.principalBalance);
      if (!plan) {
        showToast(`Deposit at least $${MIN_DEPOSIT_USD} in crypto to unlock Starter first.`, 'amber');
        return prev;
      }
      if (prev.botStatus !== 'idle') return prev;
      const durationSec = plan.sessionMinutes * 60;
      const sessionKey = `sess-${Date.now()}`;
      showToast(`${plan.name} AI Bot session started.`, 'emerald');
      return {
        ...prev,
        activePlanId: plan.id,
        botStatus: 'running',
        activeSessionKey: sessionKey,
        sessionEndTimestamp: Date.now() + serverOffsetMs + durationSec * 1000,
        sessionRemainingSec: durationSec,
        sessionDurationSec: durationSec,
        sessionPnl: 0,
        sessionTrades: 0,
        sessionSeries: [buildAnchorPoint(durationSec)],
        sessionsUsedToday: prev.sessionsUsedToday + 1
      };
    });
  }, [hydrateFromSnapshot, requireAuth, rpcReady, serverOffsetMs, showToast]);

  const pauseBot = useCallback(async () => {
    if (!requireAuth()) return;
    if (ledger.botStatus !== 'running') return;

    if (rpcReady && ledger.activeSessionKey) {
      const { data: snap, error } = await pauseBotSessionRpc({
        clientSessionKey: ledger.activeSessionKey,
        grossPnl: ledger.sessionPnl,
        totalFills: ledger.sessionTrades,
        seriesJson: ledger.sessionSeries
      });
      if (!error && snap) {
        hydrateFromSnapshot(snap);
        showToast('AI Bot paused. Withdrawals unlocked between sessions.', 'cyan');
        return;
      }
    }

    setLedger((prev) => {
      if (prev.botStatus !== 'running') return prev;
      const remaining = calcRemainingFromEpoch(prev.sessionEndTimestamp, serverOffsetMs);
      return {
        ...prev,
        botStatus: 'paused',
        sessionEndTimestamp: null,
        sessionRemainingSec: Math.max(1, remaining)
      };
    });
    showToast('AI Bot paused. Withdrawals unlocked between sessions.', 'cyan');
  }, [
    hydrateFromSnapshot,
    ledger.activeSessionKey,
    ledger.botStatus,
    ledger.sessionPnl,
    ledger.sessionSeries,
    ledger.sessionTrades,
    requireAuth,
    rpcReady,
    serverOffsetMs,
    showToast
  ]);

  const resumeBot = useCallback(async () => {
    if (!requireAuth()) return;
    if (ledger.botStatus !== 'paused') return;

    if (rpcReady && ledger.activeSessionKey) {
      const { data: snap, error } = await resumeBotSessionRpc({
        clientSessionKey: ledger.activeSessionKey
      });
      if (!error && snap) {
        hydrateFromSnapshot(snap);
        showToast('AI Bot resumed.', 'emerald');
        return;
      }
    }

    setLedger((prev) => {
      if (prev.botStatus !== 'paused') return prev;
      const rem = Math.max(1, prev.sessionRemainingSec || 1);
      return {
        ...prev,
        botStatus: 'running',
        sessionEndTimestamp: Date.now() + serverOffsetMs + rem * 1000,
        sessionRemainingSec: rem
      };
    });
    showToast('AI Bot resumed.', 'emerald');
  }, [hydrateFromSnapshot, ledger.activeSessionKey, ledger.botStatus, requireAuth, rpcReady, serverOffsetMs, showToast]);

  // Multi-network withdrawal — ALWAYS deducts realized_profit_balance FIRST, then principal_balance
  const withdrawFunds = useCallback(
    async ({ amount, networkId = 'bsc', destination = '', contactEmail = '', idempotencyKey = null }) => {
      if (!requireAuth()) return { ok: false, error: 'Sign in required' };
      if (ledger.botStatus === 'running') {
        showToast('Pause the bot or wait for the active session timer to finish before withdrawing.', 'amber');
        return { ok: false, error: 'Withdrawal locked while bot is running.' };
      }

      const net = CRYPTO_NETWORKS.find((n) => n.id === networkId) || CRYPTO_NETWORKS[0];
      const cleanAmt = Number(Number(amount).toFixed(2));
      if (!Number.isFinite(cleanAmt) || cleanAmt < MIN_WITHDRAW_USD) {
        showToast(`Minimum withdrawal is $${MIN_WITHDRAW_USD}.`, 'rose');
        return { ok: false, error: `Minimum withdrawal is $${MIN_WITHDRAW_USD}.` };
      }
      if (cleanAmt > availableToWithdraw) {
        showToast('Insufficient available balance.', 'rose');
        return { ok: false, error: 'Insufficient available balance.' };
      }
      if (cleanAmt <= net.feeUsd) {
        showToast(`Amount must exceed the ${net.symbol} network fee ($${net.feeUsd.toFixed(2)}).`, 'rose');
        return { ok: false, error: `Amount must exceed network fee ($${net.feeUsd.toFixed(2)}).` };
      }

      const addrCheck = validateCryptoAddress(net.id, destination);
      if (!addrCheck.valid) {
        showToast(addrCheck.message, 'rose');
        return { ok: false, error: addrCheck.message };
      }

      const emailToSave = (contactEmail || user?.email || '').trim();
      const key =
        idempotencyKey ||
        `wd_${user?.id || 'u'}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      if (rpcReady) {
        const { data, error } = await requestWithdrawalRpc({
          amountUsd: cleanAmt,
          asset: net.symbol,
          network: net.symbol,
          networkLabel: net.label,
          walletAddress: destination.trim(),
          email: emailToSave,
          idempotencyKey: key
        });

        if (!error && data?.snapshot) {
          hydrateFromSnapshot(data.snapshot);
          const fromProfit = Number(data.from_profit || 0);
          const fromPrincipal = Number(data.from_principal || 0);
          const feeUsd = Number(data.fee_usd ?? net.feeUsd);
          const netAmountUsd = Number(data.net_amount_usd ?? Math.max(0, cleanAmt - feeUsd));
          showToast(
            `Withdrawal requested ($${netAmountUsd.toFixed(2)} net via ${net.symbol}) — status Pending.`,
            'cyan'
          );
          return { ok: true, fromProfit, fromPrincipal, feeUsd, netAmountUsd };
        }

        if (!isMissingRpcError(error)) {
          logBackendError('requestWithdrawal', error);
          const friendlyWdMsg =
            'Could not submit your withdrawal request right now. Please try again in a moment or contact support.';
          showToast(friendlyWdMsg, 'rose');
          return { ok: false, error: friendlyWdMsg };
        }
        setRpcReady(false);
      }

      // Fallback double-entry profit-first deduction with Pending status
      let fromProfit = 0;
      let fromPrincipal = 0;
      const feeUsd = net.feeUsd;
      const netAmountUsd = Number(Math.max(0, cleanAmt - feeUsd).toFixed(2));

      setLedger((prev) => {
        fromProfit = Number(Math.min(cleanAmt, prev.realizedProfitBalance).toFixed(2));
        fromPrincipal = Number((cleanAmt - fromProfit).toFixed(2));
        const nextProfit = Number((prev.realizedProfitBalance - fromProfit).toFixed(2));
        const nextPrincipal = Number((prev.principalBalance - fromPrincipal).toFixed(2));
        const nextPlan = getPlanForBalance(nextPrincipal);
        const wdRow = {
          id: `wd-${Date.now()}`,
          amount_usd: cleanAmt,
          fee_usd: feeUsd,
          net_amount_usd: netAmountUsd,
          plan_id: prev.activePlanId,
          asset: net.symbol,
          network: net.symbol,
          network_label: net.label,
          wallet_address: destination.trim(),
          status: 'pending',
          created_at: new Date().toISOString()
        };
        const newEntries = [];

        if (fromProfit > 0) {
          newEntries.push({
            id: `le-wp-${Date.now()}`,
            entry_type: 'withdraw_profit',
            bucket: 'realized_profit',
            direction: 'debit',
            amount: fromProfit,
            signed_amount: -fromProfit,
            balance_after_principal: nextPrincipal,
            balance_after_profit: nextProfit,
            balance_after_bonus: prev.bonusBalance,
            note: `Withdrawal (pending) from realized profit via ${net.label}`,
            created_at: new Date().toISOString()
          });
        }
        if (fromPrincipal > 0) {
          newEntries.push({
            id: `le-wc-${Date.now() + 1}`,
            entry_type: 'withdraw_principal',
            bucket: 'principal',
            direction: 'debit',
            amount: fromPrincipal,
            signed_amount: -fromPrincipal,
            balance_after_principal: nextPrincipal,
            balance_after_profit: nextProfit,
            balance_after_bonus: prev.bonusBalance,
            note: `Withdrawal (pending) from principal via ${net.label}`,
            created_at: new Date().toISOString()
          });
        }

        return {
          ...prev,
          realizedProfitBalance: nextProfit,
          principalBalance: nextPrincipal,
          activePlanId: nextPlan?.id || null,
          withdrawalRequests: [wdRow, ...(prev.withdrawalRequests || [])].slice(0, 20),
          ledgerEntries: [...newEntries, ...prev.ledgerEntries].slice(0, 40),
          activityLogs: [
            {
              id: `wd-log-${Date.now()}`,
              time: nowTime(),
              pair: 'WITHDRAW',
              route: net.label,
              spread: 'Pending',
              note: `Requested $${cleanAmt.toFixed(2)} (net $${netAmountUsd.toFixed(2)} after $${feeUsd.toFixed(2)} fee)`,
              pnl: -cleanAmt,
              positive: false,
              type: 'withdraw'
            },
            ...prev.activityLogs
          ].slice(0, 40)
        };
      });

      showToast(`Withdrawal submitted ($${netAmountUsd.toFixed(2)} net via ${net.symbol}).`, 'cyan');
      return { ok: true, fromProfit, fromPrincipal, feeUsd, netAmountUsd };
    },
    [availableToWithdraw, hydrateFromSnapshot, ledger.botStatus, requireAuth, rpcReady, showToast, user?.email, user?.id]
  );

  const logoutUser = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setUser(null);
    setLedger(createEmptyLedgerState());
    setAuthModal(null);
    setAdminModalOpen(false);
    setDepositModal((prev) => ({ ...prev, open: false }));
    setWithdrawModalOpen(false);
    showToast('Signed out of Funding ai.', 'cyan');
  }, [showToast]);

  const value = {
    // Ledger & balances (canonical double-entry values)
    ...ledger,
    serverOffsetMs,
    walletBalance: availableToWithdraw,
    realizedProfit: ledger.realizedProfitBalance,
    activeSessionUnrealizedPnl,
    sessionFeeEstimate,
    sessionNetAfterFee: activeSessionUnrealizedPnl,
    availableToWithdraw,
    totalEquity,
    liveBalance: totalEquity,
    pendingDeposit,
    // Derived visibility & bonus flags
    hasStartedOrDeposited,
    isBonusOfferActive,
    bonusRemainingSec,
    bonusRate: BONUS_RATE,
    // Auth state
    user,
    isSignedIn,
    authLoading,
    lastTick,
    activePlan,
    rpcReady,
    // Modals & UI helpers
    authModal,
    depositModal,
    withdrawModalOpen,
    compareModalOpen,
    adminModalOpen,
    infoModal,
    toast,
    setToast,
    showToast,
    scrollToSection,
    openDepositModal,
    closeDepositModal,
    openWithdrawModal,
    closeWithdrawModal,
    openCompareModal,
    closeCompareModal,
    openAdminModal,
    closeAdminModal,
    openInfoModal,
    closeInfoModal,
    openAuthModal,
    closeAuthModal,
    dismissThanksBanner,
    refreshSnapshot,
    // Actions
    submitPendingDeposit,
    startNewSession,
    pauseBot,
    resumeBot,
    withdrawFunds,
    logoutUser
  };

  return <FundingContext.Provider value={value}>{children}</FundingContext.Provider>;
}

export function useFunding() {
  const ctx = useContext(FundingContext);
  if (!ctx) throw new Error('useFunding must be used within FundingProvider');
  return ctx;
}
