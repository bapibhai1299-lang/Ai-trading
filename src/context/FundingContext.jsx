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
  recordBotSessionStart,
  recordBotSessionUpdate,
  recordDepositRequest,
  recordWithdrawalRequest
} from '../lib/supabase.js';

const STORAGE_KEY = 'funding_ai_state_v2';
const MAX_SERIES_POINTS = 120;

const DEFAULT_PERSISTED = {
  walletBalance: 0, // Settled principal + settled past profits - withdrawals
  activePlanId: null,
  botStatus: 'idle', // 'idle' | 'running' | 'paused' | 'cooldown'
  sessionEndTimestamp: null, // UTC epoch ms when running session ends
  cooldownEndTimestamp: null, // UTC epoch ms when cooldown ends
  sessionRemainingSec: 0, // Derived from sessionEndTimestamp when running, saved when paused
  sessionDurationSec: 0,
  activeSessionKey: null,
  sessionPnl: 0, // Gross P&L of the active/paused session
  sessionTrades: 0,
  sessionSeries: [], // Chart points (max 120) preserved after completion until next run
  lastSessionMeta: null, // Snapshot metadata after completion
  cooldownRemainingSec: 0, // Derived from cooldownEndTimestamp
  sessionsUsedToday: 0,
  realizedProfit: 0,
  activityLogs: INITIAL_ACTIVITY_LOGS,
  transactions: [],
  user: null
};

function calcRemainingFromEpoch(endTimestamp) {
  if (!endTimestamp || !Number.isFinite(endTimestamp)) return 0;
  return Math.max(0, Math.ceil((endTimestamp - Date.now()) / 1000));
}

function nowTime() {
  return new Date().toTimeString().slice(0, 8);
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

function computeSeriesMeta(series, durationSec, remainingSec, feePct, planName) {
  const fills = (series || []).filter((pt) => !pt.isAnchor);
  const totalFills = fills.length;
  const winCount = fills.filter((pt) => pt.tradePnl >= 0).length;
  const worstTrade = totalFills
    ? Math.min(...fills.map((pt) => pt.tradePnl))
    : 0;
  const avgSpread = totalFills
    ? Number(
        (fills.reduce((sum, pt) => sum + (pt.spreadPct || 0), 0) / totalFills).toFixed(2)
      )
    : 0;
  const grossPnl = totalFills ? fills[fills.length - 1].cumulativePnl : 0;
  const fee = grossPnl > 0 ? Number(((grossPnl * feePct) / 100).toFixed(2)) : 0;
  const netPnl = Number((grossPnl - fee).toFixed(2));
  const elapsedSec = Math.max(0, (durationSec || 0) - (remainingSec || 0));

  return {
    totalFills,
    winCount,
    worstTrade: Number(worstTrade.toFixed(2)),
    avgSpread,
    grossPnl: Number(grossPnl.toFixed(2)),
    fee,
    netPnl,
    elapsedSec,
    durationSec: durationSec || 0,
    planName: planName || 'Core',
    feePct: feePct || 0,
    completedAt: nowTime()
  };
}

function settleSessionState(prev) {
  const plan = getPlanById(prev.activePlanId) || getPlanForBalance(prev.walletBalance);
  if (!plan) {
    return {
      ...prev,
      botStatus: 'idle',
      sessionEndTimestamp: null,
      sessionRemainingSec: 0,
      sessionDurationSec: 0
    };
  }

  const seriesToUse = Array.isArray(prev.sessionSeries) ? prev.sessionSeries : [];
  const gross = Number((prev.sessionPnl || 0).toFixed(2));
  const positiveProfit = Math.max(0, gross);
  const fee = Number(((positiveProfit * plan.profitFeePct) / 100).toFixed(2));
  const netCredit = Number((gross - fee).toFixed(2));
  const nextBalance = Number(Math.max(0, prev.walletBalance + netCredit).toFixed(2));
  const nextPlan = getPlanForBalance(nextBalance);
  const cooldownSec = plan.pauseHours * 3600;
  const cooldownEndTimestamp = Date.now() + cooldownSec * 1000;
  const t = nowTime();

  const metaSnapshot = {
    ...computeSeriesMeta(
      seriesToUse,
      prev.sessionDurationSec || plan.sessionMinutes * 60,
      0,
      plan.profitFeePct,
      plan.name
    ),
    grossPnl: gross,
    fee,
    netPnl: netCredit
  };

  const logEntry = {
    id: `done-${Date.now()}`,
    time: t,
    pair: 'SESSION',
    route: `${plan.name} Complete`,
    spread: `${plan.profitFeePct}% fee`,
    note:
      netCredit >= 0
        ? `Net +$${netCredit.toFixed(2)} settled after $${fee.toFixed(2)} fee · Cooldown ${plan.pauseHours}h`
        : `Session closed at -$${Math.abs(netCredit).toFixed(2)} · Cooldown ${plan.pauseHours}h`,
    pnl: netCredit,
    positive: netCredit >= 0,
    type: 'session'
  };

  const txEntry = {
    id: `tx-s-${Date.now()}`,
    type: 'session',
    amount: netCredit,
    method: `${plan.name} Bot`,
    note: `Session closed (${prev.sessionTrades} fills, $${fee.toFixed(2)} profit fee)`,
    time: t
  };

  return {
    ...prev,
    walletBalance: nextBalance,
    activePlanId: nextPlan?.id || prev.activePlanId,
    botStatus: 'cooldown',
    sessionEndTimestamp: null,
    sessionRemainingSec: 0,
    sessionDurationSec: 0,
    sessionPnl: 0, // Settled into walletBalance — zero double-counting
    sessionTrades: 0,
    lastSessionMeta: metaSnapshot,
    cooldownEndTimestamp,
    cooldownRemainingSec: cooldownSec,
    realizedProfit: Number(((prev.realizedProfit || 0) + netCredit).toFixed(2)),
    activityLogs: [logEntry, ...(prev.activityLogs || [])].slice(0, 40),
    transactions: [txEntry, ...(prev.transactions || [])].slice(0, 30)
  };
}

function loadInitialState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED;
    const parsed = JSON.parse(raw);

    let next = {
      ...DEFAULT_PERSISTED,
      ...parsed,
      sessionSeries: Array.isArray(parsed.sessionSeries)
        ? parsed.sessionSeries.slice(-MAX_SERIES_POINTS)
        : [],
      activityLogs:
        Array.isArray(parsed.activityLogs) && parsed.activityLogs.length
          ? parsed.activityLogs.slice(0, 40)
          : INITIAL_ACTIVITY_LOGS,
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions.slice(0, 30)
        : []
    };

    // Migrate legacy persisted states without epoch timestamps cleanly
    if (next.botStatus === 'running') {
      if (!next.sessionEndTimestamp && next.sessionRemainingSec > 0) {
        next.sessionEndTimestamp = Date.now() + next.sessionRemainingSec * 1000;
      }
      const rem = calcRemainingFromEpoch(next.sessionEndTimestamp);
      if (rem <= 0) {
        next = settleSessionState(next);
      } else {
        next.sessionRemainingSec = rem;
      }
    }

    if (next.botStatus === 'cooldown') {
      if (!next.cooldownEndTimestamp && next.cooldownRemainingSec > 0) {
        next.cooldownEndTimestamp = Date.now() + next.cooldownRemainingSec * 1000;
      }
      const remCool = calcRemainingFromEpoch(next.cooldownEndTimestamp);
      if (remCool <= 0) {
        next.botStatus = 'idle';
        next.cooldownEndTimestamp = null;
        next.cooldownRemainingSec = 0;
      } else {
        next.cooldownRemainingSec = remCool;
      }
    }

    return next;
  } catch {
    return DEFAULT_PERSISTED;
  }
}

const FundingContext = createContext(null);

export function FundingProvider({ children }) {
  const [state, setState] = useState(loadInitialState);
  const [authModal, setAuthModal] = useState(null); // null | 'login' | 'signup'
  const [depositModal, setDepositModal] = useState({ open: false, presetAmount: 1000 });
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [infoModal, setInfoModal] = useState({ open: false, key: null });
  const [toast, setToast] = useState(null);
  const [lastTick, setLastTick] = useState({ id: 0, dir: null, delta: 0 });
  const prevLiveRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, tone = 'emerald') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  // Persist core app state (including epoch timestamps & capped sessionSeries) to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // Sync Supabase Auth session with app state
  useEffect(() => {
    if (!supabase) return undefined;

    let mounted = true;
    const syncUser = (authUser) => {
      if (!mounted) return;
      if (!authUser) return;
      const metaName = authUser.user_metadata?.full_name || '';
      const fallback = (authUser.email || '').split('@')[0].replace(/[._-]/g, ' ');
      const displayName = (metaName || fallback || 'Trader').trim();
      setState((prev) => ({
        ...prev,
        user: {
          id: authUser.id,
          name: displayName.charAt(0).toUpperCase() + displayName.slice(1),
          email: authUser.email || ''
        }
      }));
    };

    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.user) syncUser(data.session.user);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setState((prev) => ({ ...prev, user: null }));
      } else if (session?.user) {
        syncUser(session.user);
      }
    });

    return () => {
      mounted = false;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  const activePlan = useMemo(
    () => getPlanById(state.activePlanId) || getPlanForBalance(state.walletBalance),
    [state.activePlanId, state.walletBalance]
  );

  // Derived equity values (prevents double-counting on natural settlement)
  const profitFeePct = activePlan?.profitFeePct ?? 0;
  const isSessionOpen = state.botStatus === 'running' || state.botStatus === 'paused';

  const sessionFeeEstimate = useMemo(() => {
    if (!isSessionOpen || state.sessionPnl <= 0) return 0;
    return Number(((state.sessionPnl * profitFeePct) / 100).toFixed(2));
  }, [isSessionOpen, state.sessionPnl, profitFeePct]);

  const sessionNetAfterFee = useMemo(() => {
    if (!isSessionOpen) return 0;
    return Number((state.sessionPnl - sessionFeeEstimate).toFixed(2));
  }, [isSessionOpen, state.sessionPnl, sessionFeeEstimate]);

  // liveBalance = principal + active session net P&L after fee (zero double-count)
  const liveBalance = useMemo(() => {
    const base = state.walletBalance;
    if (!isSessionOpen) return base;
    return Number(Math.max(0, base + sessionNetAfterFee).toFixed(2));
  }, [state.walletBalance, isSessionOpen, sessionNetAfterFee]);

  // Trigger clean Navbar flash whenever liveBalance changes (StrictMode-safe)
  useEffect(() => {
    if (prevLiveRef.current === null) {
      prevLiveRef.current = liveBalance;
      return;
    }
    const delta = Number((liveBalance - prevLiveRef.current).toFixed(2));
    if (Math.abs(delta) >= 0.01) {
      setLastTick({ id: Date.now(), dir: delta > 0 ? 'up' : 'down', delta });
    }
    prevLiveRef.current = liveBalance;
  }, [liveBalance]);

  // Smooth scroll helper
  const scrollToSection = useCallback((selector) => {
    const id = selector.replace(/^#/, '');
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Tamper-resistant real-time countdown driven strictly by UTC epoch timestamps
  useEffect(() => {
    if (state.botStatus !== 'running' && state.botStatus !== 'cooldown') {
      return undefined;
    }

    const syncClock = () => {
      setState((prev) => {
        if (prev.botStatus === 'running') {
          const remaining = calcRemainingFromEpoch(prev.sessionEndTimestamp);
          if (remaining <= 0) {
            const plan = getPlanById(prev.activePlanId) || getPlanForBalance(prev.walletBalance);
            if (prev.activeSessionKey && plan) {
              const gross = Number((prev.sessionPnl || 0).toFixed(2));
              const fee = gross > 0 ? Number(((gross * plan.profitFeePct) / 100).toFixed(2)) : 0;
              recordBotSessionUpdate({
                clientSessionKey: prev.activeSessionKey,
                grossPnl: gross,
                feeUsd: fee,
                netPnl: Number((gross - fee).toFixed(2)),
                totalFills: prev.sessionTrades,
                status: 'completed',
                endedAt: new Date().toISOString()
              }).catch(() => {});
            }
            return settleSessionState(prev);
          }
          if (remaining === prev.sessionRemainingSec) return prev;
          return {
            ...prev,
            sessionRemainingSec: remaining
          };
        }
        if (prev.botStatus === 'cooldown') {
          const remainingCool = calcRemainingFromEpoch(prev.cooldownEndTimestamp);
          if (remainingCool <= 0) {
            return {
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
                  note: 'Pause completed. You can start your next AI session.',
                  pnl: 0,
                  positive: true,
                  type: 'info'
                },
                ...prev.activityLogs
              ].slice(0, 40)
            };
          }
          if (remainingCool === prev.cooldownRemainingSec) return prev;
          return {
            ...prev,
            cooldownRemainingSec: remainingCool
          };
        }
        return prev;
      });
    };

    syncClock();
    const timer = setInterval(syncClock, 1000);
    const onVisible = () => {
      if (!document.hidden) syncClock();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [state.botStatus]);

  // Live bot telemetry ticks while running (updates P&L + logs + sessionSeries)
  useEffect(() => {
    if (state.botStatus !== 'running') return undefined;

    const tick = setInterval(() => {
      setState((prev) => {
        if (prev.botStatus !== 'running') return prev;
        const plan = getPlanById(prev.activePlanId) || getPlanForBalance(prev.walletBalance);
        if (!plan) return prev;

        const remaining = calcRemainingFromEpoch(prev.sessionEndTimestamp);
        if (remaining <= 0) {
          return settleSessionState(prev);
        }

        const pick = BOT_PAIRS[Math.floor(Math.random() * BOT_PAIRS.length)];
        const isWin = Math.random() > 0.22;
        const notional = Math.max(40, prev.walletBalance * (plan.dailyAllocationPct / 100) * 0.22);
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
  }, [state.botStatus]);

  // Modal Triggers
  const openDepositModal = useCallback((presetAmount = 1000) => {
    const safePreset = Number(presetAmount) >= 100 ? Number(presetAmount) : 100;
    setDepositModal({ open: true, presetAmount: safePreset });
  }, []);

  const closeDepositModal = useCallback(() => {
    setDepositModal((prev) => ({ ...prev, open: false }));
  }, []);

  const openWithdrawModal = useCallback(() => setWithdrawModalOpen(true), []);
  const closeWithdrawModal = useCallback(() => setWithdrawModalOpen(false), []);

  const openCompareModal = useCallback(() => setCompareModalOpen(true), []);
  const closeCompareModal = useCallback(() => setCompareModalOpen(false), []);

  const openInfoModal = useCallback((key) => {
    setInfoModal({ open: true, key });
  }, []);
  const closeInfoModal = useCallback(() => {
    setInfoModal({ open: false, key: null });
  }, []);

  const openAuthModal = useCallback((mode = 'login') => setAuthModal(mode), []);
  const closeAuthModal = useCallback(() => setAuthModal(null), []);

  // Crypto Deposit -> Unlock Tier -> Save to Supabase -> AUTOMATICALLY Start Epoch-Locked AI Bot Session
  const depositFunds = useCallback(
    (amount, cryptoLabel = 'USDT (TRC-20)', contactEmail = '') => {
      const cleanAmt = Number(amount);
      if (!Number.isFinite(cleanAmt) || cleanAmt < 100) {
        showToast('Minimum deposit is $100 to open the Core plan.', 'rose');
        return false;
      }

      const netMeta =
        CRYPTO_NETWORKS.find((n) => n.label === cryptoLabel) || CRYPTO_NETWORKS[0];
      const emailToSave = (contactEmail || state.user?.email || '').trim();
      const predictedBalance = Number((state.walletBalance + cleanAmt).toFixed(2));
      const predictedPlan = getPlanForBalance(predictedBalance) || getPlanById('core');
      const sessionKey = `sess-${Date.now()}-${Math.floor(Math.random() * 9999)}`;

      // Persist deposit record in Supabase
      recordDepositRequest({
        amountUsd: cleanAmt,
        planId: predictedPlan.id,
        planName: predictedPlan.name,
        asset: netMeta.asset,
        network: netMeta.network,
        networkLabel: netMeta.label,
        email: emailToSave
      }).catch(() => {});

      let unlockedName = 'Core';
      let autoStarted = false;

      setState((prev) => {
        const nextBalance = Number((prev.walletBalance + cleanAmt).toFixed(2));
        const unlockedPlan = getPlanForBalance(nextBalance);
        unlockedName = unlockedPlan?.name || 'Core';
        const t = nowTime();

        const depositTx = {
          id: `tx-d-${Date.now()}`,
          type: 'deposit',
          amount: cleanAmt,
          method: cryptoLabel,
          note: `Unlocked ${unlockedName} tier`,
          time: t
        };

        const depositLog = {
          id: `dep-${Date.now()}`,
          time: t,
          pair: 'DEPOSIT',
          route: `${cryptoLabel} → ${unlockedName}`,
          spread: `${unlockedPlan.dailyAllocationPct}% alloc`,
          note: `+$${cleanAmt.toLocaleString('en-US')} deposited · Principal $${nextBalance.toLocaleString('en-US')}`,
          pnl: cleanAmt,
          positive: true,
          type: 'deposit'
        };

        const shouldAutoStart = prev.botStatus === 'idle' && unlockedPlan;
        autoStarted = shouldAutoStart;

        if (shouldAutoStart) {
          const durationSec = unlockedPlan.sessionMinutes * 60;
          const endTs = Date.now() + durationSec * 1000;
          const startLog = {
            id: `run-${Date.now() + 1}`,
            time: t,
            pair: 'BOT LIVE',
            route: `${unlockedPlan.name} · ${unlockedPlan.sessionMinutes}m Session`,
            spread: '8 Exchanges',
            note: `Auto-started session #${prev.sessionsUsedToday + 1} after crypto deposit`,
            pnl: 0,
            positive: true,
            type: 'info'
          };

          recordBotSessionStart({
            clientSessionKey: sessionKey,
            planId: unlockedPlan.id,
            planName: unlockedPlan.name,
            principalUsd: nextBalance,
            durationSec,
            profitFeePct: unlockedPlan.profitFeePct
          }).catch(() => {});

          return {
            ...prev,
            walletBalance: nextBalance,
            activePlanId: unlockedPlan.id,
            botStatus: 'running',
            activeSessionKey: sessionKey,
            sessionEndTimestamp: endTs,
            sessionRemainingSec: durationSec,
            sessionDurationSec: durationSec,
            sessionPnl: 0,
            sessionTrades: 0,
            sessionSeries: [buildAnchorPoint(durationSec)],
            lastSessionMeta: null,
            cooldownEndTimestamp: null,
            cooldownRemainingSec: 0,
            sessionsUsedToday: prev.sessionsUsedToday + 1,
            activityLogs: [startLog, depositLog, ...prev.activityLogs].slice(0, 40),
            transactions: [depositTx, ...prev.transactions].slice(0, 30)
          };
        }

        return {
          ...prev,
          walletBalance: nextBalance,
          activePlanId: unlockedPlan?.id || prev.activePlanId,
          activityLogs: [depositLog, ...prev.activityLogs].slice(0, 40),
          transactions: [depositTx, ...prev.transactions].slice(0, 30)
        };
      });

      showToast(
        autoStarted
          ? `Deposited $${cleanAmt.toLocaleString('en-US')} via ${cryptoLabel} · ${unlockedName} unlocked & Bot started!`
          : `Added $${cleanAmt.toLocaleString('en-US')} via ${cryptoLabel} · ${unlockedName} tier active.`,
        'emerald'
      );

      setTimeout(() => scrollToSection('#bot-runner'), 250);
      return true;
    },
    [scrollToSection, showToast, state.user?.email, state.walletBalance]
  );

  // Manual start session (strictly blocked during running/paused/cooldown)
  const startNewSession = useCallback(() => {
    setState((prev) => {
      const plan = getPlanById(prev.activePlanId) || getPlanForBalance(prev.walletBalance);
      if (!plan) {
        showToast('Deposit at least $100 in crypto to unlock a plan first.', 'amber');
        return prev;
      }
      if (prev.botStatus === 'running') return prev;
      if (prev.botStatus === 'cooldown') {
        const rem = calcRemainingFromEpoch(prev.cooldownEndTimestamp);
        if (rem > 0) {
          showToast('Cooldown is locked in real time. Please wait until it finishes.', 'amber');
          return prev;
        }
      }
      if (prev.sessionsUsedToday >= plan.maxSessionsPerDay) {
        showToast(
          `Daily limit reached (${plan.maxSessionsPerDay}/${plan.maxSessionsPerDay}). Upgrade tier for more daily sessions.`,
          'amber'
        );
        return prev;
      }

      const durationSec = plan.sessionMinutes * 60;
      const endTs = Date.now() + durationSec * 1000;
      const sessionKey = `sess-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
      const startLog = {
        id: `start-${Date.now()}`,
        time: nowTime(),
        pair: 'BOT LIVE',
        route: `${plan.name} · ${plan.sessionMinutes}m Session`,
        spread: '8 Exchanges',
        note: `Started session #${prev.sessionsUsedToday + 1} of ${plan.maxSessionsPerDay}`,
        pnl: 0,
        positive: true,
        type: 'info'
      };

      recordBotSessionStart({
        clientSessionKey: sessionKey,
        planId: plan.id,
        planName: plan.name,
        principalUsd: prev.walletBalance,
        durationSec,
        profitFeePct: plan.profitFeePct
      }).catch(() => {});

      showToast(`${plan.name} AI Bot session started.`, 'emerald');
      return {
        ...prev,
        activePlanId: plan.id,
        botStatus: 'running',
        activeSessionKey: sessionKey,
        sessionEndTimestamp: endTs,
        sessionRemainingSec: durationSec,
        sessionDurationSec: durationSec,
        sessionPnl: 0,
        sessionTrades: 0,
        sessionSeries: [buildAnchorPoint(durationSec)],
        lastSessionMeta: null,
        cooldownEndTimestamp: null,
        cooldownRemainingSec: 0,
        sessionsUsedToday: prev.sessionsUsedToday + 1,
        activityLogs: [startLog, ...prev.activityLogs].slice(0, 40)
      };
    });
  }, [showToast]);

  const pauseBot = useCallback(() => {
    setState((prev) => {
      if (prev.botStatus !== 'running') return prev;
      const remaining = calcRemainingFromEpoch(prev.sessionEndTimestamp);
      if (remaining <= 0) {
        return settleSessionState(prev);
      }
      return {
        ...prev,
        botStatus: 'paused',
        sessionEndTimestamp: null,
        sessionRemainingSec: remaining,
        activityLogs: [
          {
            id: `pause-${Date.now()}`,
            time: nowTime(),
            pair: 'SYSTEM',
            route: 'Bot Paused',
            spread: 'Withdrawals Open',
            note: 'Session paused. You may resume or withdraw principal now.',
            pnl: 0,
            positive: true,
            type: 'info'
          },
          ...prev.activityLogs
        ].slice(0, 40)
      };
    });
    showToast('AI Bot paused. Withdrawals unlocked between sessions.', 'cyan');
  }, [showToast]);

  const resumeBot = useCallback(() => {
    setState((prev) => {
      if (prev.botStatus !== 'paused') return prev;
      const remaining = Math.max(1, prev.sessionRemainingSec || 1);
      const nextEndTs = Date.now() + remaining * 1000;
      return {
        ...prev,
        botStatus: 'running',
        sessionEndTimestamp: nextEndTs,
        sessionRemainingSec: remaining,
        activityLogs: [
          {
            id: `resume-${Date.now()}`,
            time: nowTime(),
            pair: 'SYSTEM',
            route: 'Bot Resumed',
            spread: 'Live',
            note: 'Continuing active spread scan.',
            pnl: 0,
            positive: true,
            type: 'info'
          },
          ...prev.activityLogs
        ].slice(0, 40)
      };
    });
    showToast('AI Bot resumed.', 'emerald');
  }, [showToast]);

  const withdrawFunds = useCallback(
    (amount, method = 'USDT (TRC-20)', destination = '', contactEmail = '') => {
      const cleanAmt = Number(amount);
      if (state.botStatus === 'running') {
        showToast('Pause the bot or wait for the active session timer to finish before withdrawing.', 'amber');
        return false;
      }
      if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
        showToast('Enter a valid withdrawal amount.', 'rose');
        return false;
      }
      if (cleanAmt > state.walletBalance) {
        showToast('Insufficient settled principal balance.', 'rose');
        return false;
      }

      const netMeta =
        CRYPTO_NETWORKS.find((n) => n.label === method) || CRYPTO_NETWORKS[0];
      const emailToSave = (contactEmail || state.user?.email || '').trim();

      // Persist withdrawal request in Supabase
      recordWithdrawalRequest({
        amountUsd: cleanAmt,
        planId: state.activePlanId || getPlanForBalance(state.walletBalance)?.id || null,
        asset: netMeta.asset,
        network: netMeta.network,
        networkLabel: netMeta.label,
        walletAddress: destination,
        email: emailToSave
      }).catch(() => {});

      setState((prev) => {
        const nextBalance = Number((prev.walletBalance - cleanAmt).toFixed(2));
        const nextPlan = getPlanForBalance(nextBalance);
        const t = nowTime();

        const tx = {
          id: `tx-w-${Date.now()}`,
          type: 'withdraw',
          amount: -cleanAmt,
          method,
          note: destination ? `To ${destination}` : 'Crypto withdrawal',
          time: t
        };

        const log = {
          id: `wd-${Date.now()}`,
          time: t,
          pair: 'WITHDRAW',
          route: `${method}`,
          spread: nextPlan ? `${nextPlan.name} active` : 'No active plan',
          note: `Withdrew $${cleanAmt.toLocaleString('en-US')} · Principal $${nextBalance.toLocaleString('en-US')}`,
          pnl: -cleanAmt,
          positive: false,
          type: 'withdraw'
        };

        return {
          ...prev,
          walletBalance: nextBalance,
          activePlanId: nextPlan?.id || null,
          activityLogs: [log, ...prev.activityLogs].slice(0, 40),
          transactions: [tx, ...prev.transactions].slice(0, 30)
        };
      });

      showToast(`Withdrew $${cleanAmt.toLocaleString('en-US')} via ${method}.`, 'cyan');
      return true;
    },
    [showToast, state.activePlanId, state.botStatus, state.user?.email, state.walletBalance]
  );

  const loginUser = useCallback(
    (trader) => {
      setState((prev) => ({ ...prev, user: trader }));
      setAuthModal(null);
      showToast(`Signed in as ${trader.name}.`, 'emerald');
    },
    [showToast]
  );

  const logoutUser = useCallback(() => {
    if (supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    setState((prev) => ({ ...prev, user: null }));
    showToast('Signed out of Funding ai.', 'cyan');
  }, [showToast]);

  const resetAccount = useCallback(() => {
    prevLiveRef.current = 0;
    setState((prev) => ({
      ...DEFAULT_PERSISTED,
      user: prev.user
    }));
    setLastTick({ id: 0, dir: null, delta: 0 });
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    showToast('Account balance, chart history, and session logs cleared.', 'cyan');
  }, [showToast]);

  const value = {
    ...state,
    principalBalance: state.walletBalance,
    liveBalance,
    sessionFeeEstimate,
    sessionNetAfterFee,
    lastTick,
    activePlan,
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
    depositFunds,
    startNewSession,
    pauseBot,
    resumeBot,
    withdrawFunds,
    loginUser,
    logoutUser,
    resetAccount
  };

  return <FundingContext.Provider value={value}>{children}</FundingContext.Provider>;
}

export function useFunding() {
  const ctx = useContext(FundingContext);
  if (!ctx) throw new Error('useFunding must be used within FundingProvider');
  return ctx;
}
