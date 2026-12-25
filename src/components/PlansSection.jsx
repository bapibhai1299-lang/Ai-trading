import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  PauseCircle,
  Percent,
  CalendarClock,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  Headphones,
  Crown
} from 'lucide-react';
import { PLANS, formatCountdown, formatMoney } from '../data/fundingData.js';
import { useFunding } from '../context/FundingContext.jsx';

export default function PlansSection() {
  const {
    principalBalance,
    availableToWithdraw,
    activePlan,
    isBonusOfferActive,
    bonusRemainingSec,
    openDepositModal,
    openCompareModal,
    openWithdrawModal,
    botStatus
  } = useFunding();

  return (
    <section id="plans" className="relative py-20 sm:py-24 lg:py-28 overflow-hidden">
      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[780px] h-[420px] rounded-full bg-[#00E599]/[0.06] blur-[140px]" />

      <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading Row (Screenshot 5 aligned) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
        >
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00E599] mb-3">
              Deposit-to-Plan Tiers
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-[-0.03em] text-white">
              Your deposit opens your plan
            </h2>
            <p className="mt-3 text-coolGray max-w-2xl text-[15px] sm:text-base">
              No subscription and no plan to buy. Deposit $10 and Starter opens; upgrade anytime to
              Core ($100), Prime, Private, Elite, or Sovereign.
            </p>
          </div>

          <button
            type="button"
            onClick={openCompareModal}
            className="self-start md:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F1420] border border-white/10 hover:border-[#00E599]/40 text-sm font-medium text-white hover:text-[#00E599] transition-colors group"
          >
            <span>Compare plans</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </button>
        </motion.div>

        {/* One-Time 30-Minute 15% First-Time Login Bonus Banner */}
        {isBonusOfferActive && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 rounded-2xl bg-gradient-to-r from-[#00E599]/15 via-[#0F1B2E] to-[#00B8FF]/15 border border-[#00E599]/40 px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[0_0_32px_rgba(0,229,153,0.16)]"
          >
            <div className="flex items-center gap-3 text-center sm:text-left">
              <span className="w-10 h-10 rounded-xl bg-[#00E599]/20 border border-[#00E599]/40 text-[#00E599] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm sm:text-base font-display font-bold text-white">
                  First-Login Offer:{' '}
                  <span className="text-[#00E599]">+15% Extra Bonus</span> on your deposit
                </p>
                <p className="text-xs text-coolGray">
                  One-time verified account offer. Deposit before the timer ends to claim automatically.
                </p>
              </div>
            </div>

            <div className="px-4 py-2 rounded-xl bg-[#070B13] border border-[#00E599]/40 text-center shrink-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-coolGray">
                Expires in
              </p>
              <p className="font-mono text-xl font-bold text-[#00E599] tabular-nums leading-tight">
                {formatCountdown(bonusRemainingSec)}
              </p>
            </div>
          </motion.div>
        )}

        {/* 6-Column Tier Plan Cards (Starter $10 through Sovereign $10,000) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {PLANS.map((plan, idx) => {
            const isCurrent = activePlan?.id === plan.id;
            const isUnlocked = principalBalance >= plan.deposit;
            const isRecommended = plan.id === 'private';
            const bonusAmt = Number((plan.deposit * 0.15).toFixed(plan.deposit < 100 ? 2 : 0));

            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: idx * 0.06 }}
                className={`relative flex flex-col rounded-[24px] p-5 border transition-all duration-300 ${
                  isCurrent
                    ? 'bg-gradient-to-b from-[#132033] to-[#0A101B] border-[#00E599]/60 shadow-[0_20px_50px_-20px_rgba(0,229,153,0.35)]'
                    : isRecommended
                    ? 'bg-gradient-to-b from-[#11192A] to-[#0B101B] border-[#00B8FF]/40 shadow-[0_18px_48px_-22px_rgba(0,184,255,0.28)]'
                    : 'bg-[#0C111C]/95 border-white/[0.08] hover:border-white/20'
                }`}
              >
                {/* Top Status Pill */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span className="font-display text-base font-bold text-white">{plan.name}</span>
                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00E599]/15 border border-[#00E599]/40 text-[#00E599] font-mono text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      Active
                    </span>
                  ) : isUnlocked ? (
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/80 font-mono text-[10px]">
                      Unlocked
                    </span>
                  ) : plan.badge ? (
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                        plan.id === 'sovereign'
                          ? 'bg-[#00E599]/15 border-[#00E599]/35 text-[#00E599]'
                          : 'bg-[#00B8FF]/15 border-[#00B8FF]/35 text-[#00B8FF]'
                      }`}
                    >
                      {plan.badge}
                    </span>
                  ) : null}
                </div>

                {/* Deposit Figure */}
                <div>
                  <p className="font-mono text-[2.05rem] font-bold text-white tabular-nums tracking-tight leading-none">
                    ${plan.deposit.toLocaleString('en-US')}
                  </p>
                  <p className="mt-1.5 text-xs text-coolGray">deposited</p>
                  {isBonusOfferActive && (
                    <div className="mt-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#00E599]/15 border border-[#00E599]/40 font-mono text-[10.5px] font-bold text-[#00E599]">
                      <Sparkles className="w-3 h-3" />
                      <span>+15% Extra Bonus (+${bonusAmt.toLocaleString('en-US')})</span>
                    </div>
                  )}
                </div>

                {/* Primary CTA Button */}
                <button
                  type="button"
                  onClick={() => openDepositModal(plan.deposit)}
                  className={`mt-5 w-full py-2.5 px-3 rounded-full text-xs sm:text-[13px] font-bold transition-all duration-200 active:scale-[0.98] ${
                    isRecommended || isCurrent
                      ? 'btn-shimmer bg-[#00E599] hover:bg-[#1ef0ab] text-[#04110C] shadow-[0_0_24px_rgba(0,229,153,0.3)]'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/15 hover:border-[#00E599]/40'
                  }`}
                >
                  {isCurrent ? `Add funds ($${plan.deposit.toLocaleString('en-US')})` : `Deposit $${plan.deposit.toLocaleString('en-US')}`}
                </button>

                {/* Daily Allocation Callout */}
                <div className="mt-6 pt-5 border-t border-white/[0.07]">
                  <p className="text-[11px] font-mono text-coolGray mb-1.5">
                    {idx === 0 ? 'What you get:' : `All of ${PLANS[idx - 1].name}, plus:`}
                  </p>
                  <p className="font-mono text-[1.75rem] font-bold text-white tabular-nums leading-none">
                    {plan.dailyAllocationPct}%
                  </p>
                  <p className="mt-1 text-xs text-coolGray">of your deposit a day</p>
                </div>

                {/* Specs List */}
                <div className="mt-5 pt-4 border-t border-white/[0.07] space-y-2.5 text-xs text-white/85 flex-1">
                  <div className="flex items-start gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#00E599] mt-0.5 shrink-0" />
                    <span>{plan.sessionMinutes}-minute sessions</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <PauseCircle className="w-3.5 h-3.5 text-[#00B8FF] mt-0.5 shrink-0" />
                    <span>{plan.pauseHours}-hour pause between sessions</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Percent className="w-3.5 h-3.5 text-[#00E599] mt-0.5 shrink-0" />
                    <span>
                      {plan.profitFeePct === 0 ? (
                        <strong className="text-[#00E599]">0% fee on profit</strong>
                      ) : (
                        `${plan.profitFeePct}% fee on profit`
                      )}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CalendarClock className="w-3.5 h-3.5 text-coolGray mt-0.5 shrink-0" />
                    <span>{plan.maxSessionsPerDay} sessions a day at most</span>
                  </div>

                  {/* Exclusive Tier Perk */}
                  <div className="pt-2 mt-2 border-t border-white/[0.05] flex items-start gap-2 text-[#cbd5e1]">
                    {plan.id === 'sovereign' ? (
                      <Crown className="w-3.5 h-3.5 text-amber-300 mt-0.5 shrink-0" />
                    ) : plan.id === 'elite' ? (
                      <Headphones className="w-3.5 h-3.5 text-[#00B8FF] mt-0.5 shrink-0" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#00E599] mt-0.5 shrink-0" />
                    )}
                    <span className="text-[11.5px] leading-snug">{plan.perk}</span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Exact Required Note Below Cards + Live Wallet Shortcut */}
        <div className="mt-8 rounded-2xl bg-[#0C111C]/90 border border-white/[0.08] px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-center sm:text-left">
            <ShieldCheck className="w-5 h-5 text-[#00E599] shrink-0 hidden sm:block" />
            <p className="text-sm text-white/90">
              Your deposit stays yours on every plan. Withdraw any time between sessions.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {availableToWithdraw > 0 && (
              <span className="font-mono text-xs text-coolGray">
                Available: <strong className="text-[#00E599]">${formatMoney(availableToWithdraw)}</strong>
              </span>
            )}
            <button
              type="button"
              onClick={openWithdrawModal}
              className="px-4 py-2 rounded-full text-xs font-semibold border border-white/15 hover:border-[#00B8FF]/45 bg-white/[0.04] text-white transition-colors"
            >
              {botStatus === 'running' ? 'Withdraw (Locked)' : 'Withdraw Funds'}
            </button>
          </div>
        </div>

        <p className="mt-3 text-center text-[11px] font-mono text-coolGray/75">
          Crypto-only deposits &amp; withdrawals · Server-anchored UTC session and cooldown timers.
        </p>
      </div>
    </section>
  );
}
