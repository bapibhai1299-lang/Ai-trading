import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  Sparkles,
  Activity,
  Clock,
  Layers,
  Percent,
  Wallet
} from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';
import { formatCountdown, formatMoney } from '../data/fundingData.js';

const TRUST_ITEMS = [
  { icon: Wallet, label: '$100', sub: 'Minimum Deposit' },
  { icon: Clock, label: '20–40 min', sub: 'Session Length' },
  { icon: Layers, label: '8 Exchanges', sub: 'Live Scanner' },
  { icon: Percent, label: '0%–10%', sub: 'Fee on Profit Only' }
];

const MINI_BARS = [34, 52, 46, 68, 58, 76, 66, 84, 72, 92, 81, 96];

export default function HeroSection() {
  const {
    totalEquity,
    activeSessionUnrealizedPnl,
    hasStartedOrDeposited,
    activePlan,
    botStatus,
    sessionRemainingSec,
    openDepositModal,
    scrollToSection
  } = useFunding();

  return (
    <section
      id="top"
      className="relative pt-[110px] pb-16 sm:pt-[128px] sm:pb-20 lg:pt-[136px] lg:pb-24 overflow-hidden"
    >
      {/* Ambient Background Grid + Radial Glows */}
      <div className="pointer-events-none absolute inset-0 bg-cyber-grid hero-grid-mask opacity-90" />
      <motion.div
        animate={{ scale: [1, 1.08, 1], opacity: [0.3, 0.42, 0.3] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-36 left-1/4 w-[520px] h-[520px] rounded-full bg-[#00E599]/20 blur-[120px]"
      />
      <motion.div
        animate={{ scale: [1.05, 1, 1.05], opacity: [0.22, 0.34, 0.22] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute top-10 right-[12%] w-[460px] h-[460px] rounded-full bg-[#00B8FF]/20 blur-[130px]"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-6 text-center lg:text-left">
            <motion.button
              type="button"
              onClick={() => scrollToSection('#plans')}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="group inline-flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-full bg-[#0F1420]/90 border border-white/[0.1] hover:border-[#00E599]/45 backdrop-blur-md transition-colors mb-7"
            >
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#00E599]/15 text-[#00E599] text-[11px] font-mono font-semibold uppercase tracking-wider">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00E599] opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#00E599]" />
                </span>
                New
              </span>
              <span className="text-[12.5px] font-medium text-white/90">
                10 Coins · Deposit opens your AI Bot tier
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-coolGray group-hover:text-[#00E599] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </motion.button>

            <motion.h1
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08 }}
              className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.08] tracking-[-0.03em] text-white"
            >
              Welcome to the new{' '}
              <span className="text-gradient-brand">AI trading world.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.16 }}
              className="mt-5 text-[1rem] sm:text-[1.08rem] leading-[1.68] text-coolGray max-w-xl mx-auto lg:mx-0"
            >
              No subscriptions and nothing complex to configure. Deposit from{' '}
              <span className="font-mono text-white font-semibold">$100</span> to unlock your
              Funding ai Bot tier — sessions start automatically, scan{' '}
              <span className="text-white font-semibold">8 exchanges</span>, and keep your
              deposit withdrawable between sessions.
            </motion.p>

            {/* Dual CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.24 }}
              className="mt-8 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5"
            >
              <button
                type="button"
                onClick={() => openDepositModal(activePlan?.deposit || 1000)}
                className="btn-shimmer group w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] text-[#04110C] text-[15px] font-bold shadow-emerald-glow hover:shadow-emerald-glow-lg transition-all active:scale-[0.97]"
              >
                <span>{hasStartedOrDeposited ? 'Add Deposit' : 'Deposit & Auto-Start'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('#live-spreads')}
                className="group w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#0F1420]/90 hover:bg-[#151C2C] text-white text-[15px] font-semibold border border-white/[0.12] hover:border-[#00B8FF]/45 backdrop-blur-md transition-all"
              >
                <Sparkles className="w-4 h-4 text-[#00B8FF]" />
                <span>See Live Spreads</span>
              </button>
            </motion.div>

            {/* Trust Stats Row */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.34 }}
              className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto lg:mx-0"
            >
              {TRUST_ITEMS.map(({ icon: Icon, label, sub }) => (
                <div
                  key={label}
                  className="rounded-2xl bg-[#0F1420]/65 border border-white/[0.06] px-3 py-3 text-center lg:text-left backdrop-blur-sm hover:border-[#00E599]/25 transition-colors"
                >
                  <div className="flex items-center justify-center lg:justify-start gap-1.5 text-white font-mono text-[13px] font-semibold tabular-nums">
                    <Icon className="w-3.5 h-3.5 text-[#00E599] shrink-0" />
                    <span>{label}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-coolGray">{sub}</p>
                </div>
              ))}
            </motion.div>
          </div>

          {/* Right Live Connected Bot Card */}
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative"
          >
            <div
              className="pointer-events-none absolute -inset-4 rounded-[36px] bg-gradient-to-tr from-[#00E599]/20 via-transparent to-[#00B8FF]/20 blur-2xl opacity-75"
              aria-hidden="true"
            />

            <div className="relative rounded-[28px] glass-panel shadow-glass-card p-5 sm:p-6 overflow-hidden">
              <div className="absolute top-0 inset-x-10 h-px bg-gradient-to-r from-transparent via-[#00E599]/60 to-transparent" />

              {/* Top bar */}
              <div className="flex items-center justify-between pb-4 border-b border-white/[0.07]">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00E599]/75" />
                  </div>
                  <span className="text-[11px] font-mono text-coolGray tracking-wide">
                    FUNDING-AI · {activePlan ? activePlan.name.toUpperCase() : 'LIVE SCANNER'}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#00E599]/15 border border-[#00E599]/30 text-[#00E599] text-[10.5px] font-mono font-semibold uppercase">
                  <span
                    className={`w-1.5 h-1.5 rounded-full bg-[#00E599] ${
                      botStatus === 'running' ? 'animate-pulse' : ''
                    }`}
                  />
                  {botStatus === 'running'
                    ? `Live · ${formatCountdown(sessionRemainingSec)}`
                    : botStatus === 'paused'
                    ? 'Paused'
                    : botStatus === 'cooldown'
                    ? 'Cooldown'
                    : 'Ready'}
                </span>
              </div>

              {/* Balance & Session Readout */}
              <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-mono text-coolGray flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#00B8FF]" />
                    <span>{activePlan ? `${activePlan.name} Tier Active` : 'Live Wallet Balance'}</span>
                  </p>
                  <p className="mt-1 font-mono text-[2rem] sm:text-[2.25rem] font-bold text-white tabular-nums tracking-tight leading-none">
                    ${formatMoney(totalEquity)}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#00E599]/10 border border-[#00E599]/30 px-3.5 py-2 text-right">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#00E599]/90">
                    {botStatus === 'running' || botStatus === 'paused' ? 'Session Net' : 'Top Spread Now'}
                  </p>
                  <p
                    className={`font-mono text-base sm:text-lg font-bold tabular-nums leading-tight ${
                      (botStatus === 'running' || botStatus === 'paused') && activeSessionUnrealizedPnl < 0
                        ? 'text-rose-400'
                        : 'text-[#00E599]'
                    }`}
                  >
                    {botStatus === 'running' || botStatus === 'paused'
                      ? `${activeSessionUnrealizedPnl >= 0 ? '+' : '-'}$${formatMoney(Math.abs(activeSessionUnrealizedPnl))}`
                      : 'SOL 1.07%'}
                  </p>
                </div>
              </div>

              {/* Visual Activity Bars */}
              <div className="relative mt-5 rounded-2xl bg-[#070B13] border border-white/[0.06] p-4 overflow-hidden">
                <div className="pointer-events-none absolute inset-0 bg-cyber-grid-fine opacity-70" />
                <div className="relative flex items-center justify-between text-[11px] font-mono mb-3">
                  <span className="text-white font-semibold">8-Exchange Spread Velocity</span>
                  <span className="inline-flex items-center gap-1 text-[#00B8FF]">
                    <Activity className="w-3 h-3" />
                    MEXC → OKX
                  </span>
                </div>

                <div className="relative flex items-end justify-between gap-2 h-[120px] pt-2">
                  {MINI_BARS.map((h, i) => (
                    <motion.div
                      key={i}
                      initial={{ height: 0 }}
                      animate={{ height: `${h}%` }}
                      transition={{ delay: 0.2 + i * 0.04, duration: 0.55 }}
                      className={`flex-1 rounded-t-md ${
                        i >= 9
                          ? 'bg-gradient-to-t from-[#00B8FF]/80 to-[#00E599]'
                          : 'bg-gradient-to-t from-[#00E599]/20 to-[#00E599]/65'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Quick Actions inside Hero Card */}
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => openDepositModal(activePlan?.deposit || 1000)}
                  className="py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-[#00E599]/15 border border-white/10 hover:border-[#00E599]/40 text-xs font-semibold text-white transition-colors"
                >
                  Open Deposit Modal
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('#bot-runner')}
                  className="py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-[#00B8FF]/15 border border-white/10 hover:border-[#00B8FF]/40 text-xs font-semibold text-white transition-colors"
                >
                  Go to Bot Runner →
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
