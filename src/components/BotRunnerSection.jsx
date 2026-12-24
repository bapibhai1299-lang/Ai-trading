import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  Pause,
  Play,
  ArrowUpRight,
  Wallet,
  ShieldAlert,
  Lock,
  Sparkles,
  Plus,
  CheckCircle2,
  X
} from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';
import { formatCountdown, formatMoney } from '../data/fundingData.js';
import SessionPnlChart from './SessionPnlChart.jsx';

const STATUS_META = {
  idle: { label: 'Ready', dot: '#94A3B8', text: 'text-coolGray', bg: 'bg-white/[0.06] border-white/15' },
  running: { label: 'Running', dot: '#00E599', text: 'text-[#00E599]', bg: 'bg-[#00E599]/15 border-[#00E599]/35' },
  paused: { label: 'Paused', dot: '#00B8FF', text: 'text-[#00B8FF]', bg: 'bg-[#00B8FF]/15 border-[#00B8FF]/35' },
  cooldown: { label: 'Cooldown', dot: '#F59E0B', text: 'text-amber-300', bg: 'bg-amber-400/15 border-amber-400/35' }
};

export default function BotRunnerSection() {
  const {
    principalBalance,
    realizedProfitBalance,
    bonusBalance,
    availableToWithdraw,
    totalEquity,
    activeSessionUnrealizedPnl,
    hasStartedOrDeposited,
    thanksBannerDismissed,
    dismissThanksBanner,
    activePlan,
    botStatus,
    sessionRemainingSec,
    sessionDurationSec,
    sessionPnl,
    sessionTrades,
    cooldownRemainingSec,
    sessionsUsedToday,
    activityLogs,
    openDepositModal,
    openWithdrawModal,
    startNewSession,
    pauseBot,
    resumeBot
  } = useFunding();

  const meta = STATUS_META[botStatus] || STATUS_META.idle;
  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  let progressRatio = 0;
  let ringColor = '#00E599';
  let ringMainText = '00:00';
  let ringSubText = 'no active run';

  if (botStatus === 'running' || botStatus === 'paused') {
    progressRatio = sessionDurationSec > 0 ? 1 - sessionRemainingSec / sessionDurationSec : 0;
    ringColor = botStatus === 'paused' ? '#00B8FF' : '#00E599';
    ringMainText = formatCountdown(sessionRemainingSec);
    ringSubText = botStatus === 'paused' ? 'paused' : 'left';
  } else if (botStatus === 'cooldown') {
    const totalCool = (activePlan?.pauseHours || 1) * 3600;
    progressRatio = totalCool > 0 ? 1 - cooldownRemainingSec / totalCool : 0;
    ringColor = '#F59E0B';
    ringMainText = formatCountdown(cooldownRemainingSec);
    ringSubText = 'cooldown';
  } else if (activePlan) {
    ringMainText = `${activePlan.sessionMinutes}:00`;
    ringSubText = 'ready';
    progressRatio = 0.08;
  }

  const dashOffset = circumference - Math.min(1, Math.max(0, progressRatio)) * circumference;
  const isWithdrawBlocked = botStatus === 'running';

  return (
    <section id="bot-runner" className="relative py-20 sm:py-24 lg:py-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10"
        >
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00B8FF] mb-3">
              Live AI Bot Runner
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-[-0.03em] text-white">
              Deposit opens the plan. Bot runs the session.
            </h2>
            <p className="mt-3 text-coolGray max-w-2xl text-[15px] sm:text-base">
              Real-time execution state synced with your double-entry ledger and server-anchored
              UTC timers. Pause, resume, inspect live telemetry, and withdraw crypto between sessions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openDepositModal(activePlan?.deposit || 1000)}
              className="btn-shimmer inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#00E599] text-[#04110C] text-xs font-bold shadow-[0_0_20px_rgba(0,229,153,0.3)]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{hasStartedOrDeposited ? 'Add Deposit' : 'Deposit to Start'}</span>
            </button>
          </div>
        </motion.div>

        {/* Post-Deposit / Active Confirmation Banner */}
        <AnimatePresence>
          {hasStartedOrDeposited && !thanksBannerDismissed && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-6 flex items-center justify-between gap-3 rounded-2xl bg-[#00E599]/10 border border-[#00E599]/35 px-5 py-3.5"
            >
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#00E599]/20 text-[#00E599] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-white">Thanks for starting</p>
                  <p className="text-xs text-coolGray">
                    Your {activePlan?.name || 'Funding ai'} tier is active. Principal, realized
                    profit, and live equity are synced below.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissThanksBanner}
                className="p-1.5 rounded-full text-coolGray hover:text-white hover:bg-white/10 transition-colors shrink-0"
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Cabinet Glass Window */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.65 }}
          className="relative rounded-[28px] glass-panel shadow-glass-card overflow-hidden"
        >
          <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#00E599]/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#00B8FF]/10 blur-3xl" />

          {/* Window Chrome */}
          <div className="relative flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-b border-white/[0.07] bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
              </div>
              <span className="text-xs font-mono text-coolGray">
                Funding ai Cabinet · Live Bot Session
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono text-coolGray">
                Plan:{' '}
                <strong className="text-white">
                  {activePlan ? `${activePlan.name} ($${activePlan.deposit.toLocaleString('en-US')})` : 'None (Deposit $100+)'}
                </strong>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-semibold ${meta.bg} ${meta.text}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${botStatus === 'running' ? 'animate-pulse' : ''}`}
                  style={{ backgroundColor: meta.dot }}
                />
                {meta.label}
              </span>
            </div>
          </div>

          <div className="relative grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07]">
            {/* Left Panel: Ring + Live PnL + Controls */}
            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row items-center gap-7 sm:gap-8">
                {/* Countdown Ring */}
                <div className="relative w-[144px] h-[144px] shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 136 136">
                    <circle
                      cx="68"
                      cy="68"
                      r={radius}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="7"
                    />
                    <motion.circle
                      cx="68"
                      cy="68"
                      r={radius}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      animate={{ strokeDashoffset: dashOffset }}
                      transition={{ duration: 0.45, ease: 'easeOut' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-mono text-[1.4rem] font-bold text-white tabular-nums leading-none">
                      {ringMainText}
                    </span>
                    <span className="text-[11px] font-mono text-coolGray mt-1">
                      {ringSubText}
                    </span>
                  </div>
                </div>

                {/* Main Balance & Session P&L */}
                <div className="text-center sm:text-left min-w-0">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-coolGray">
                    {botStatus === 'running' || botStatus === 'paused' ? 'Total Equity (Live)' : 'Wallet Balance'}
                  </p>
                  <p className="mt-1 font-mono text-[2.3rem] sm:text-[2.65rem] font-bold text-white tabular-nums tracking-tight leading-none">
                    ${formatMoney(totalEquity)}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-xs font-mono text-coolGray">
                    <span>
                      Principal: <strong className="text-white">${formatMoney(principalBalance)}</strong>
                    </span>
                    <span>
                      Realized:{' '}
                      <strong className={realizedProfitBalance >= 0 ? 'text-[#00E599]' : 'text-rose-400'}>
                        +${formatMoney(realizedProfitBalance)}
                      </strong>
                    </span>
                    {bonusBalance > 0 && (
                      <span>
                        Bonus: <strong className="text-[#00B8FF]">+${formatMoney(bonusBalance)}</strong>
                      </span>
                    )}
                    {(botStatus === 'running' || botStatus === 'paused') && (
                      <span>
                        Open net:{' '}
                        <strong className={activeSessionUnrealizedPnl >= 0 ? 'text-[#00E599]' : 'text-rose-400'}>
                          {activeSessionUnrealizedPnl >= 0 ? '+' : '-'}${formatMoney(Math.abs(activeSessionUnrealizedPnl))}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 4-cell Stat Strip */}
              <div className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-white/[0.08] bg-white/[0.08]">
                <div className="bg-[#0A0F1A] px-3.5 py-3">
                  <p className="text-[10.5px] font-mono text-coolGray">Withdrawable</p>
                  <p className="mt-0.5 text-sm font-mono font-bold text-white tabular-nums">
                    ${formatMoney(availableToWithdraw)}
                  </p>
                </div>
                <div className="bg-[#0A0F1A] px-3.5 py-3">
                  <p className="text-[10.5px] font-mono text-coolGray">Daily Alloc</p>
                  <p className="mt-0.5 text-sm font-mono font-bold text-[#00E599] tabular-nums">
                    {activePlan ? `${activePlan.dailyAllocationPct}%` : '—'}
                  </p>
                </div>
                <div className="bg-[#0A0F1A] px-3.5 py-3">
                  <p className="text-[10.5px] font-mono text-coolGray">Fee on Profit</p>
                  <p className="mt-0.5 text-sm font-mono font-bold text-[#00B8FF] tabular-nums">
                    {activePlan ? `${activePlan.profitFeePct}%` : '—'}
                  </p>
                </div>
                <div className="bg-[#0A0F1A] px-3.5 py-3">
                  <p className="text-[10.5px] font-mono text-coolGray">Sessions Today</p>
                  <p className="mt-0.5 text-sm font-mono font-bold text-white tabular-nums">
                    {sessionsUsedToday} of {activePlan?.maxSessionsPerDay || 0}
                  </p>
                </div>
              </div>

              {/* Working Bot Controls */}
              <div className="mt-6 flex flex-wrap gap-2.5">
                {!activePlan && (
                  <button
                    type="button"
                    onClick={() => openDepositModal(100)}
                    className="btn-shimmer inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#00E599] text-[#04110C] text-sm font-bold shadow-emerald-glow"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Deposit $100 &amp; Auto-Start Bot</span>
                  </button>
                )}

                {activePlan && botStatus === 'idle' && (
                  <button
                    type="button"
                    onClick={startNewSession}
                    className="btn-shimmer inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#00E599] text-[#04110C] text-sm font-bold shadow-emerald-glow"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start {activePlan.sessionMinutes}m Session</span>
                  </button>
                )}

                {botStatus === 'running' && (
                  <button
                    type="button"
                    onClick={pauseBot}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#00B8FF] hover:bg-[#38caff] text-[#031018] text-sm font-bold transition-colors"
                  >
                    <Pause className="w-4 h-4 fill-current" />
                    <span>Pause Bot</span>
                  </button>
                )}

                {botStatus === 'paused' && (
                  <button
                    type="button"
                    onClick={resumeBot}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#00E599] hover:bg-[#19f0a7] text-[#04110C] text-sm font-bold transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Resume Bot</span>
                  </button>
                )}

                {botStatus === 'cooldown' && (
                  <div className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 text-xs sm:text-sm font-mono font-semibold">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Cooldown Locked · {formatCountdown(cooldownRemainingSec)}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={openWithdrawModal}
                  className={`inline-flex items-center gap-2 px-4 py-3 rounded-full border text-xs sm:text-sm font-semibold transition-colors ${
                    isWithdrawBlocked
                      ? 'bg-white/[0.02] border-amber-400/35 text-amber-300 hover:bg-amber-400/10'
                      : 'bg-white/[0.04] border-white/15 text-white hover:border-[#00E599]/40'
                  }`}
                >
                  {isWithdrawBlocked ? (
                    <Lock className="w-4 h-4" />
                  ) : (
                    <Wallet className="w-4 h-4 text-[#00B8FF]" />
                  )}
                  <span>{isWithdrawBlocked ? 'Withdraw Locked' : 'Withdraw'}</span>
                </button>
              </div>

              {/* Clear Status Banner when Running */}
              {isWithdrawBlocked && (
                <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-amber-400/10 border border-amber-400/25 px-3.5 py-2.5 text-xs text-amber-200">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-300" />
                  <span>
                    Withdrawals are locked while a session is actively running. Pause Bot or wait for the real-time session timer to finish.
                  </span>
                </div>
              )}
            </div>

            {/* Right Panel: Live Activity Logs Feed */}
            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-semibold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#00B8FF]" />
                  Bot Activity Logs
                </span>
                <span className="text-[11px] font-mono text-coolGray">
                  {botStatus === 'running' ? '● Scanning 8 exchanges' : 'Live telemetry'}
                </span>
              </div>

              <div className="divide-y divide-white/[0.06] max-h-[340px] overflow-y-auto pr-1">
                <AnimatePresence initial={false}>
                  {activityLogs.map((log) => (
                    <motion.div
                      key={log.id}
                      layout
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28 }}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="hidden sm:inline font-mono text-[11px] text-coolGray/75 tabular-nums w-14 shrink-0">
                          {log.time}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs sm:text-sm font-semibold text-white truncate">
                              {log.pair}
                            </span>
                            <span className="text-[10.5px] font-mono text-[#00B8FF] truncate">
                              {log.route}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-coolGray truncate mt-0.5">
                            {log.note}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {log.pnl !== 0 ? (
                          <p
                            className={`font-mono text-xs sm:text-sm font-bold tabular-nums ${
                              log.positive ? 'text-[#00E599]' : 'text-rose-400'
                            }`}
                          >
                            {log.positive ? '+' : '-'}${formatMoney(Math.abs(log.pnl))}
                          </p>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-coolGray">
                            <ArrowUpRight className="w-3 h-3" />
                            event
                          </span>
                        )}
                        <p className="font-mono text-[10px] text-coolGray">{log.spread}</p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Live Session P&L Chart (Candles | Line) directly below countdown/controls/logs */}
          <SessionPnlChart />
        </motion.div>
      </div>
    </section>
  );
}
