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
  getPlanById,
  getPlanForBalance
} from '../data/fundingData.js';
import {
  supabase,
  isEmailVerifiedUser,
  fetchWalletSnapshot,
  initFirstLoginBonusRpc,
  depositWithBonusRpc,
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
    planName: planName || 'Core',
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
    emailConfirmedAt: authUser.email_confirmed_at || authUser.confirmed_at || null,
    isVerified: isEmailVerifiedUser(authUser)
  };
}

function createEmptyLedgerState() {
  return {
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
    firstLoginAt: null,
    bonusOfferSeenAt: null,
    bonusExpiresAt: null,
    firstLoginBonusClaimedAt: null,
    thanksBannerDismissed: false
  };
}

function userCacheKey(userId) {
  return `funding_ai_ui_cache_v3_${userId}`;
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
      sessionSeries: Array.isArray(parsed.sessionSeries)
        ? parsed.sessionSeries.slice(-MAX_SERIES_POINTS)
        : [],
      activityLogs:
        Array.isArray(parsed.activityLogs) && parsed.activityLogs.length
          ? parsed.activityLogs.slice(0, 40)
          : INITIAL_ACTIVITY_LOGS,
      ledgerEntries: Array.isArray(parsed.ledgerEntries)
        ? parsed.ledgerEntries.slice(0, 40)
        : []
    };
  } catch {
    return null;
  }
}

function saveUserCache(userId, ledgerState) {
  if (!userId) return;
  try {
    window.localStorage.setItem(userCacheKey(userId), JSON.stringify(ledgerState));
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

// Pure double-entry settlement helper (used both for fallback consistency & exact math parity)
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
  const [unverifiedEmail, setUnverifiedEmail] = useState(null);
  const [ledger, setLedger] = useState(createEmptyLedgerState);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [rpcReady, setRpcReady] = useState(true);
  const [bonusRemainingSec, setBonusRemainingSec] = useState(0);
  const [authModal, setAuthModal] = useState(null); // null | 'login' | 'signup' | 'verify'
  const [depositModal, setDepositModal] = useState({ open: false, presetAmount: 1000 });
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [infoModal, setInfoModal] = useState({ open: false, key: null });
  const [toast, setToast] = useState(null);
  const [lastTick, setLastTick] = useState({ id: 0, dir: null, delta: 0 });
  const prevEquityRef = useRef(null);
  const toastTimerRef = useRef(null);
  const completingRef = useRef(false);
  const lastSyncRef = useRef(0);

  const isVerifiedUser = Boolean(user && user.isVerified);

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

    setLedger((prev) => ({
      ...prev,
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
      firstLoginAt: bonus.first_login_at || prev.firstLoginAt,
      bonusOfferSeenAt: bonus.bonus_offer_seen_at || prev.bonusOfferSeenAt,
      bonusExpiresAt: bonus.bonus_expires_at || prev.bonusExpiresAt,
      firstLoginBonusClaimedAt: bonus.first_login_bonus_claimed_at || prev.firstLoginBonusClaimedAt
    }));
  }, []);

  // Load verified user's ledger & initialize one-time 30-min bonus window
  const loadVerifiedAccount = useCallback(
    async (verifiedUser) => {
      if (!verifiedUser?.id || !verifiedUser.isVerified) return;

      // Start from per-user cache immediately so UI has no flash
      const cached = loadUserCache(verifiedUser.id);
      if (cached) {
        setLedger(cached);
      } else {
        setLedger(createEmptyLedgerState());
      }

      if (!supabase) return;

      const { data: snap, error: snapErr } = await fetchWalletSnapshot();
      if (snapErr) {
        if (isMissingRpcError(snapErr)) {
          setRpcReady(false);
          // Initialize one-time bonus timestamp locally scoped to this verified user
          setLedger((prev) => {
            if (!prev.firstLoginBonusClaimedAt && !prev.bonusOfferSeenAt) {
              const nowIso = new Date().toISOString();
              const expIso = new Date(Date.now() + BONUS_DURATION_MS).toISOString();
              return {
                ...prev,
                firstLoginAt: nowIso,
                bonusOfferSeenAt: nowIso,
                bonusExpiresAt: expIso
              };
            }
            return prev;
          });
        }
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

  // Real Supabase Auth Session Listener + /auth/callback handling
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
        setUnverifiedEmail(null);
        setLedger(createEmptyLedgerState());
        return;
      }

      const formatted = formatUserObject(authUser);
      setUser(formatted);

      if (!formatted.isVerified) {
        setUnverifiedEmail(formatted.email);
        setLedger(createEmptyLedgerState());
        return;
      }

      setUnverifiedEmail(null);
      await loadVerifiedAccount(formatted);
    };

    const bootstrapAuth = async () => {
      try {
        // Explicit PKCE callback exchange on /auth/callback
        if (window.location.pathname === '/auth/callback') {
          const params = new URLSearchParams(window.location.search);
          const code = params.get('code');
          if (code) {
            await supabase.auth.exchangeCodeForSession(code).catch(() => {});
          }
          window.history.replaceState({}, document.title, '/');
        }

        const { data } = await supabase.auth.getSession();
        await handleAuthUser(data?.session?.user || null);
        if (data?.session?.user && isEmailVerifiedUser(data.session.user)) {
          const cameFromCallback =
            window.location.search.includes('code=') ||
            window.location.hash.includes('access_token=');
          if (cameFromCallback) {
            window.history.replaceState({}, document.title, '/');
            showToast('Email verified! Welcome to Funding ai.', 'emerald');
          }
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    bootstrapAuth();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setUnverifiedEmail(null);
        setLedger(createEmptyLedgerState());
        return;
      }
      if (session?.user) {
        handleAuthUser(session.user);
        if (event === 'SIGNED_IN' && isEmailVerifiedUser(session.user)) {
          setAuthModal(null);
        }
      }
    });

    return () => {
      active = false;
      sub?.subscription?.unsubscribe();
    };
  }, [loadVerifiedAccount, showToast]);

  // Persist per-user UI cache (chart candles & thanks dismissal) — NEVER shared across users
  useEffect(() => {
    if (isVerifiedUser && user?.id) {
      saveUserCache(user.id, ledger);
    }
  }, [isVerifiedUser, user?.id, ledger]);

  const activePlan = useMemo(
    () => getPlanById(ledger.activePlanId) || getPlanForBalance(ledger.principalBalance),
    [ledger.activePlanId, ledger.principalBalance]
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

  // Single canonical flag controlling pre-start promo card vs post-deposit/active state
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
    if (!isVerifiedUser || ledger.firstLoginBonusClaimedAt || !ledger.bonusExpiresAt) {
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
  }, [isVerifiedUser, ledger.firstLoginBonusClaimedAt, ledger.bonusExpiresAt, serverOffsetMs]);

  const isBonusOfferActive = Boolean(
    isVerifiedUser &&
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

  // Require real verified email before any trading/cabinet action
  const requireVerifiedAuth = useCallback(() => {
    if (!user) {
      setAuthModal('login');
      showToast('Please sign in with a verified email account to continue.', 'amber');
      return false;
    }
    if (!user.isVerified) {
      setAuthModal('verify');
      showToast('Please verify your email address before trading or depositing.', 'amber');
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
            if (rpcReady && isVerifiedUser && ledger.activeSessionKey) {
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
    isVerifiedUser,
    hydrateFromSnapshot,
    showToast
  ]);

  // Live telemetry ticks while running (updates sessionPnl, logs, chart series, and syncs to DB periodically)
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
        const notional = Math.max(40, prev.principalBalance * (plan.dailyAllocationPct / 100) * 0.22);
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

        // Persist snapshot every ~12 seconds to Supabase bot_sessions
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
    (presetAmount = 1000) => {
      if (!requireVerifiedAuth()) return;
      const safePreset = Number(presetAmount) >= 100 ? Number(presetAmount) : 100;
      setDepositModal({ open: true, presetAmount: safePreset });
    },
    [requireVerifiedAuth]
  );

  const closeDepositModal = useCallback(() => {
    setDepositModal((prev) => ({ ...prev, open: false }));
  }, []);

  const openWithdrawModal = useCallback(() => {
    if (!requireVerifiedAuth()) return;
    setWithdrawModalOpen(true);
  }, [requireVerifiedAuth]);

  const closeWithdrawModal = useCallback(() => setWithdrawModalOpen(false), []);
  const openCompareModal = useCallback(() => setCompareModalOpen(true), []);
  const closeCompareModal = useCallback(() => setCompareModalOpen(false), []);
  const openInfoModal = useCallback((key) => setInfoModal({ open: true, key }), []);
  const closeInfoModal = useCallback(() => setInfoModal({ open: false, key: null }), []);

  const openAuthModal = useCallback(
    (mode = 'login') => {
      if (user && !user.isVerified) {
        setAuthModal('verify');
      } else {
        setAuthModal(mode);
      }
    },
    [user]
  );
  const closeAuthModal = useCallback(() => setAuthModal(null), []);

  const dismissThanksBanner = useCallback(() => {
    setLedger((prev) => ({ ...prev, thanksBannerDismissed: true }));
  }, []);

  // Deposit -> Credit Principal + Optional 15% One-Time Bonus -> Auto-Start Session
  const depositFunds = useCallback(
    async (amount, cryptoLabel = 'USDT (TRC-20)', contactEmail = '') => {
      if (!requireVerifiedAuth()) return { ok: false, error: 'Verification required' };

      const cleanAmt = Number(amount);
      if (!Number.isFinite(cleanAmt) || cleanAmt < 100) {
        showToast('Minimum deposit is $100 to open the Core plan.', 'rose');
        return { ok: false, error: 'Minimum deposit is $100.' };
      }

      const netMeta = CRYPTO_NETWORKS.find((n) => n.label === cryptoLabel) || CRYPTO_NETWORKS[0];
      const emailToSave = (contactEmail || user?.email || '').trim();

      // Primary path: atomic Postgres RPC
      if (rpcReady) {
        const { data, error } = await depositWithBonusRpc({
          amountUsd: cleanAmt,
          asset: netMeta.asset,
          network: netMeta.network,
          networkLabel: netMeta.label,
          email: emailToSave
        });

        if (!error && data?.snapshot) {
          hydrateFromSnapshot(data.snapshot);
          const bonusCredited = Number(data.bonus_credited || 0);
          setLedger((prev) => ({
            ...prev,
            thanksBannerDismissed: false,
            activityLogs: [
              {
                id: `dep-${Date.now()}`,
                time: nowTime(),
                pair: 'DEPOSIT',
                route: `${cryptoLabel}`,
                spread: bonusCredited > 0 ? `+$${bonusCredited.toFixed(2)} bonus` : 'Confirmed',
                note: `+$${cleanAmt.toLocaleString('en-US')} deposited to Principal`,
                pnl: cleanAmt,
                positive: true,
                type: 'deposit'
              },
              ...prev.activityLogs
            ].slice(0, 40)
          }));
          showToast(
            bonusCredited > 0
              ? `Deposited $${cleanAmt.toLocaleString('en-US')} + $${bonusCredited.toFixed(2)} 15% bonus!`
              : `Deposited $${cleanAmt.toLocaleString('en-US')} via ${cryptoLabel}.`,
            'emerald'
          );
          setTimeout(() => scrollToSection('#bot-runner'), 250);
          return {
            ok: true,
            bonusCredited,
            newBalance: Number(data.snapshot.total_equity || 0),
            planName: getPlanById(data.snapshot.active_plan_id)?.name || 'Core'
          };
        }

        if (!isMissingRpcError(error)) {
          showToast(error?.message || 'Deposit failed.', 'rose');
          return { ok: false, error: error?.message || 'Deposit failed.' };
        }
        setRpcReady(false);
      }

      // Fallback path (only if SQL migration hasn't been executed on remote DB yet)
      let bonusCredited = 0;
      let nextPlanName = 'Core';
      let nextTotal = 0;

      setLedger((prev) => {
        const nextPrincipal = Number((prev.principalBalance + cleanAmt).toFixed(2));
        const unlockedPlan = getPlanForBalance(nextPrincipal);
        nextPlanName = unlockedPlan?.name || 'Core';
        const eligibleBonus =
          !prev.firstLoginBonusClaimedAt &&
          prev.bonusExpiresAt &&
          Date.now() + serverOffsetMs <= Date.parse(prev.bonusExpiresAt);
        bonusCredited = eligibleBonus ? Number((cleanAmt * BONUS_RATE).toFixed(2)) : 0;
        const nextBonus = Number((prev.bonusBalance + bonusCredited).toFixed(2));
        nextTotal = Number((nextPrincipal + prev.realizedProfitBalance + nextBonus).toFixed(2));

        const t = nowTime();
        const newEntries = [
          {
            id: `le-d-${Date.now()}`,
            entry_type: 'deposit',
            bucket: 'principal',
            direction: 'credit',
            amount: cleanAmt,
            signed_amount: cleanAmt,
            balance_after_principal: nextPrincipal,
            balance_after_profit: prev.realizedProfitBalance,
            balance_after_bonus: nextBonus,
            note: `Crypto deposit via ${cryptoLabel} (${nextPlanName})`,
            created_at: new Date().toISOString()
          }
        ];

        if (bonusCredited > 0) {
          newEntries.unshift({
            id: `le-b-${Date.now() + 1}`,
            entry_type: 'bonus',
            bucket: 'bonus',
            direction: 'credit',
            amount: bonusCredited,
            signed_amount: bonusCredited,
            balance_after_principal: nextPrincipal,
            balance_after_profit: prev.realizedProfitBalance,
            balance_after_bonus: nextBonus,
            note: `15% first-login deposit bonus on $${cleanAmt.toFixed(2)}`,
            created_at: new Date().toISOString()
          });
        }

        const shouldStart = prev.botStatus === 'idle' && unlockedPlan;
        const durationSec = shouldStart ? unlockedPlan.sessionMinutes * 60 : prev.sessionDurationSec;
        const sessionKey = shouldStart ? `sess-${Date.now()}` : prev.activeSessionKey;

        return {
          ...prev,
          principalBalance: nextPrincipal,
          bonusBalance: nextBonus,
          activePlanId: unlockedPlan?.id || prev.activePlanId,
          confirmedDepositsCount: prev.confirmedDepositsCount + 1,
          firstLoginBonusClaimedAt:
            bonusCredited > 0 ? new Date().toISOString() : prev.firstLoginBonusClaimedAt,
          thanksBannerDismissed: false,
          botStatus: shouldStart ? 'running' : prev.botStatus,
          activeSessionKey: sessionKey,
          sessionEndTimestamp: shouldStart
            ? Date.now() + serverOffsetMs + durationSec * 1000
            : prev.sessionEndTimestamp,
          sessionRemainingSec: shouldStart ? durationSec : prev.sessionRemainingSec,
          sessionDurationSec: durationSec,
          sessionPnl: shouldStart ? 0 : prev.sessionPnl,
          sessionTrades: shouldStart ? 0 : prev.sessionTrades,
          sessionSeries: shouldStart ? [buildAnchorPoint(durationSec)] : prev.sessionSeries,
          sessionsUsedToday: shouldStart ? prev.sessionsUsedToday + 1 : prev.sessionsUsedToday,
          ledgerEntries: [...newEntries, ...prev.ledgerEntries].slice(0, 40),
          activityLogs: [
            {
              id: `dep-${Date.now()}`,
              time: t,
              pair: 'DEPOSIT',
              route: `${cryptoLabel} → ${nextPlanName}`,
              spread: bonusCredited > 0 ? `+$${bonusCredited.toFixed(2)} bonus` : 'Confirmed',
              note: `+$${cleanAmt.toLocaleString('en-US')} deposited to Principal`,
              pnl: cleanAmt,
              positive: true,
              type: 'deposit'
            },
            ...prev.activityLogs
          ].slice(0, 40)
        };
      });

      showToast(
        bonusCredited > 0
          ? `Deposited $${cleanAmt.toLocaleString('en-US')} + $${bonusCredited.toFixed(2)} 15% bonus!`
          : `Deposited $${cleanAmt.toLocaleString('en-US')} via ${cryptoLabel}.`,
        'emerald'
      );
      setTimeout(() => scrollToSection('#bot-runner'), 250);
      return { ok: true, bonusCredited, newBalance: nextTotal, planName: nextPlanName };
    },
    [hydrateFromSnapshot, requireVerifiedAuth, rpcReady, scrollToSection, serverOffsetMs, showToast, user?.email]
  );

  // Start Bot Session
  const startNewSession = useCallback(async () => {
    if (!requireVerifiedAuth()) return;
    if (rpcReady) {
      const { data: snap, error } = await startBotSessionRpc();
      if (!error && snap) {
        hydrateFromSnapshot(snap);
        showToast('AI Bot session started.', 'emerald');
        return;
      }
      if (!isMissingRpcError(error)) {
        showToast(error?.message || 'Could not start session.', 'amber');
        return;
      }
      setRpcReady(false);
    }

    setLedger((prev) => {
      const plan = getPlanById(prev.activePlanId) || getPlanForBalance(prev.principalBalance);
      if (!plan) {
        showToast('Deposit at least $100 in crypto to unlock a plan first.', 'amber');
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
  }, [hydrateFromSnapshot, requireVerifiedAuth, rpcReady, serverOffsetMs, showToast]);

  const pauseBot = useCallback(async () => {
    if (!requireVerifiedAuth()) return;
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
    requireVerifiedAuth,
    rpcReady,
    serverOffsetMs,
    showToast
  ]);

  const resumeBot = useCallback(async () => {
    if (!requireVerifiedAuth()) return;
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
  }, [hydrateFromSnapshot, ledger.activeSessionKey, ledger.botStatus, requireVerifiedAuth, rpcReady, serverOffsetMs, showToast]);

  // Withdraw funds — ALWAYS deducts realized_profit_balance FIRST, then principal_balance
  const withdrawFunds = useCallback(
    async (amount, method = 'USDT (TRC-20)', destination = '', contactEmail = '') => {
      if (!requireVerifiedAuth()) return { ok: false, error: 'Verification required' };
      if (ledger.botStatus === 'running') {
        showToast('Pause the bot or wait for the active session timer to finish before withdrawing.', 'amber');
        return { ok: false, error: 'Withdrawal locked while bot is running.' };
      }

      const cleanAmt = Number(Number(amount).toFixed(2));
      if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
        showToast('Enter a valid withdrawal amount.', 'rose');
        return { ok: false, error: 'Invalid withdrawal amount.' };
      }
      if (cleanAmt > availableToWithdraw) {
        showToast('Insufficient available balance.', 'rose');
        return { ok: false, error: 'Insufficient available balance.' };
      }

      const netMeta = CRYPTO_NETWORKS.find((n) => n.label === method) || CRYPTO_NETWORKS[0];
      const emailToSave = (contactEmail || user?.email || '').trim();

      if (rpcReady) {
        const { data, error } = await requestWithdrawalRpc({
          amountUsd: cleanAmt,
          asset: netMeta.asset,
          network: netMeta.network,
          networkLabel: netMeta.label,
          walletAddress: destination,
          email: emailToSave
        });

        if (!error && data?.snapshot) {
          hydrateFromSnapshot(data.snapshot);
          const fromProfit = Number(data.from_profit || 0);
          const fromPrincipal = Number(data.from_principal || 0);
          showToast(
            `Withdrew $${cleanAmt.toFixed(2)} (${
              fromProfit > 0 ? `$${fromProfit.toFixed(2)} profit` : ''
            }${fromProfit > 0 && fromPrincipal > 0 ? ' + ' : ''}${
              fromPrincipal > 0 ? `$${fromPrincipal.toFixed(2)} principal` : ''
            }).`,
            'cyan'
          );
          return { ok: true, fromProfit, fromPrincipal };
        }

        if (!isMissingRpcError(error)) {
          showToast(error?.message || 'Withdrawal failed.', 'rose');
          return { ok: false, error: error?.message || 'Withdrawal failed.' };
        }
        setRpcReady(false);
      }

      // Fallback double-entry profit-first deduction
      let fromProfit = 0;
      let fromPrincipal = 0;
      setLedger((prev) => {
        fromProfit = Number(Math.min(cleanAmt, prev.realizedProfitBalance).toFixed(2));
        fromPrincipal = Number((cleanAmt - fromProfit).toFixed(2));
        const nextProfit = Number((prev.realizedProfitBalance - fromProfit).toFixed(2));
        const nextPrincipal = Number((prev.principalBalance - fromPrincipal).toFixed(2));
        const nextPlan = getPlanForBalance(nextPrincipal);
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
            note: `Crypto withdrawal from realized profit via ${method}`,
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
            note: `Crypto withdrawal from principal via ${method}`,
            created_at: new Date().toISOString()
          });
        }

        return {
          ...prev,
          realizedProfitBalance: nextProfit,
          principalBalance: nextPrincipal,
          activePlanId: nextPlan?.id || null,
          ledgerEntries: [...newEntries, ...prev.ledgerEntries].slice(0, 40),
          activityLogs: [
            {
              id: `wd-${Date.now()}`,
              time: nowTime(),
              pair: 'WITHDRAW',
              route: `${method}`,
              spread: nextPlan ? `${nextPlan.name} active` : 'No active plan',
              note: `Withdrew $${cleanAmt.toFixed(2)} ($${fromProfit.toFixed(2)} profit, $${fromPrincipal.toFixed(2)} principal)`,
              pnl: -cleanAmt,
              positive: false,
              type: 'withdraw'
            },
            ...prev.activityLogs
          ].slice(0, 40)
        };
      });

      showToast(`Withdrew $${cleanAmt.toFixed(2)} via ${method}.`, 'cyan');
      return { ok: true, fromProfit, fromPrincipal };
    },
    [
      availableToWithdraw,
      hydrateFromSnapshot,
      ledger.botStatus,
      requireVerifiedAuth,
      rpcReady,
      showToast,
      user?.email
    ]
  );

  const refreshAuthStatus = useCallback(async () => {
    if (!supabase) return { verified: false, error: new Error('Supabase is not configured.') };
    const { data, error } = await supabase.auth.refreshSession();
    if (error) return { verified: false, error };
    const authUser = data?.user || data?.session?.user || null;
    if (authUser && isEmailVerifiedUser(authUser)) {
      const formatted = formatUserObject(authUser);
      setUser(formatted);
      setUnverifiedEmail(null);
      setAuthModal(null);
      await loadVerifiedAccount(formatted);
      showToast('Email verified! Your account is now active.', 'emerald');
      return { verified: true, error: null };
    }
    return { verified: false, error: null };
  }, [loadVerifiedAccount, showToast]);

  const logoutUser = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setUser(null);
    setUnverifiedEmail(null);
    setLedger(createEmptyLedgerState());
    setAuthModal(null);
    setDepositModal((prev) => ({ ...prev, open: false }));
    setWithdrawModalOpen(false);
    showToast('Signed out of Funding ai.', 'cyan');
  }, [showToast]);

  const value = {
    // Ledger & balances (canonical double-entry values)
    ...ledger,
    walletBalance: availableToWithdraw, // backward-compatible alias = principal + realized profit
    realizedProfit: ledger.realizedProfitBalance,
    activeSessionUnrealizedPnl,
    sessionFeeEstimate,
    sessionNetAfterFee: activeSessionUnrealizedPnl,
    availableToWithdraw,
    totalEquity,
    liveBalance: totalEquity,
    // Derived visibility & bonus flags
    hasStartedOrDeposited,
    isBonusOfferActive,
    bonusRemainingSec,
    bonusRate: BONUS_RATE,
    // Auth state
    user,
    isVerifiedUser,
    unverifiedEmail,
    setUnverifiedEmail,
    authLoading,
    lastTick,
    activePlan,
    rpcReady,
    // Modals & UI helpers
    authModal,
    depositModal,
    withdrawModalOpen,
    compareModalOpen,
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
    openInfoModal,
    closeInfoModal,
    openAuthModal,
    closeAuthModal,
    dismissThanksBanner,
    // Actions
    depositFunds,
    startNewSession,
    pauseBot,
    resumeBot,
    withdrawFunds,
    refreshAuthStatus,
    logoutUser
  };

  return <FundingContext.Provider value={value}>{children}</FundingContext.Provider>;
}

export function useFunding() {
  const ctx = useContext(FundingContext);
  if (!ctx) throw new Error('useFunding must be used within FundingProvider');
  return ctx;
}
