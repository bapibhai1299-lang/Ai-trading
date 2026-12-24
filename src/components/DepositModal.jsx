import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ArrowRight,
  Coins,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Zap
} from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';
import {
  CRYPTO_NETWORKS,
  DEPOSIT_PRESETS,
  formatMoney,
  getPlanForBalance
} from '../data/fundingData.js';

export default function DepositModal() {
  const {
    depositModal,
    closeDepositModal,
    principalBalance,
    isBonusOfferActive,
    bonusRemainingSec,
    user,
    depositFunds
  } = useFunding();

  const [amountInput, setAmountInput] = useState('1000');
  const [contactEmail, setContactEmail] = useState('');
  const [networkId, setNetworkId] = useState(CRYPTO_NETWORKS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [doneInfo, setDoneInfo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (depositModal.open) {
      setAmountInput(String(depositModal.presetAmount || 1000));
      setContactEmail(user?.email || '');
      setNetworkId(CRYPTO_NETWORKS[0].id);
      setDoneInfo(null);
      setSubmitting(false);
      setError('');
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [depositModal.open, depositModal.presetAmount, user?.email]);

  const numericAmount = Number(amountInput) || 0;
  const projectedPrincipal = principalBalance + Math.max(0, numericAmount);
  const projectedPlan = getPlanForBalance(projectedPrincipal);
  const bonusPreview =
    isBonusOfferActive && numericAmount >= 100
      ? Number((numericAmount * 0.15).toFixed(2))
      : 0;
  const selectedNetwork =
    CRYPTO_NETWORKS.find((n) => n.id === networkId) || CRYPTO_NETWORKS[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (numericAmount < 100) {
      setError('Minimum deposit is $100 to open the Core plan.');
      return;
    }
    setError('');
    setSubmitting(true);

    const res = await depositFunds(numericAmount, selectedNetwork.label, contactEmail);
    setSubmitting(false);
    if (res?.ok) {
      setDoneInfo({
        amount: numericAmount,
        bonusCredited: res.bonusCredited || 0,
        method: selectedNetwork.label,
        planName: res.planName || projectedPlan?.name || 'Core',
        newBalance: res.newBalance ?? projectedPrincipal
      });
    } else if (res?.error) {
      setError(res.error);
    }
  };

  return (
    <AnimatePresence>
      {depositModal.open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDepositModal();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 22, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-lg rounded-[28px] bg-[#0B101B] border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden my-auto"
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00E599] via-[#2CE6C5] to-[#00B8FF]" />

            <button
              type="button"
              onClick={closeDepositModal}
              className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-coolGray hover:text-white flex items-center justify-center transition-colors"
              aria-label="Close deposit modal"
            >
              <X className="w-4 h-4" />
            </button>

            {doneInfo ? (
              <div className="p-8 text-center">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                  className="w-16 h-16 rounded-full bg-[#00E599]/15 border border-[#00E599]/40 text-[#00E599] flex items-center justify-center mx-auto"
                >
                  <CheckCircle2 className="w-9 h-9" />
                </motion.div>

                <h3 className="mt-5 font-display text-2xl font-bold text-white">
                  {doneInfo.planName} Unlocked &amp; Bot Running
                </h3>
                <p className="mt-2 text-sm text-coolGray">
                  Your crypto deposit of{' '}
                  <strong className="text-white">${formatMoney(doneInfo.amount)}</strong> via{' '}
                  {doneInfo.method} succeeded. Your AI Bot session is now live.
                </p>

                <div className="mt-6 rounded-2xl bg-[#070B13] border border-white/[0.08] p-4 space-y-2 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-coolGray">Total Equity</span>
                    <span className="text-[#00E599] font-bold">${formatMoney(doneInfo.newBalance)}</span>
                  </div>
                  {doneInfo.bonusCredited > 0 && (
                    <div className="flex justify-between">
                      <span className="text-coolGray">15% First-Login Bonus</span>
                      <span className="text-[#00B8FF] font-bold">+${formatMoney(doneInfo.bonusCredited)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-coolGray">Active Plan</span>
                    <span className="text-white font-semibold">{doneInfo.planName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-coolGray">Network</span>
                    <span className="text-[#00B8FF]">{doneInfo.method}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-coolGray">Bot Status</span>
                    <span className="text-[#00E599]">● Running Now</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closeDepositModal}
                  className="mt-7 w-full py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] text-[#04110C] font-bold text-sm shadow-emerald-glow transition-colors"
                >
                  Watch Live Bot Runner
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#00E599]">
                    Crypto Deposit · Instant Tier Unlock
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-white">
                    Deposit to open your plan
                  </h3>
                  <p className="mt-1 text-xs text-coolGray">
                    Crypto-only rails. Confirming your deposit unlocks the matching tier and starts the bot automatically.
                  </p>
                </div>

                {/* Preset Pills */}
                <div>
                  <label className="block text-xs font-mono text-coolGray mb-2">
                    Quick Plan Presets
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DEPOSIT_PRESETS.map((amt) => {
                      const active = Number(amountInput) === amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setAmountInput(String(amt));
                            setError('');
                          }}
                          className={`px-3.5 py-2 rounded-full font-mono text-xs font-bold border transition-all ${
                            active
                              ? 'bg-[#00E599] border-[#00E599] text-[#04110C]'
                              : 'bg-white/[0.04] border-white/10 text-coolGray hover:text-white hover:border-white/25'
                          }`}
                        >
                          ${amt.toLocaleString('en-US')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Amount Input */}
                <div>
                  <label className="block text-xs font-mono text-coolGray mb-1.5">
                    Deposit Amount (USD Equivalent)
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-mono text-lg font-bold text-[#00E599]">
                      $
                    </span>
                    <input
                      type="number"
                      min="100"
                      step="10"
                      value={amountInput}
                      onChange={(e) => {
                        setAmountInput(e.target.value);
                        setError('');
                      }}
                      className="w-full pl-9 pr-4 py-3.5 rounded-xl bg-[#070B13] border border-white/15 focus:border-[#00E599] focus:ring-2 focus:ring-[#00E599]/20 font-mono text-xl font-bold text-white outline-none transition-all"
                    />
                  </div>
                  {error && <p className="mt-1.5 text-xs text-rose-400 font-mono">{error}</p>}
                </div>

                {/* Email Input (saved to backend with deposit request) */}
                <div>
                  <label className="block text-xs font-mono text-coolGray mb-1.5">
                    Confirmation Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00E599] text-sm text-white placeholder:text-coolGray/45 outline-none"
                  />
                </div>

                {/* Live Tier Unlock Preview */}
                <div className="rounded-2xl bg-[#070B13] border border-[#00E599]/25 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-coolGray">
                      Tier Unlocked
                    </p>
                    <p className="mt-0.5 font-display text-lg font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#00E599]" />
                      {projectedPlan ? projectedPlan.name : 'Minimum $100 required'}
                    </p>
                    {projectedPlan && (
                      <p className="text-[11px] font-mono text-coolGray mt-0.5">
                        {projectedPlan.dailyAllocationPct}% alloc · {projectedPlan.sessionMinutes}m run · {projectedPlan.profitFeePct}% profit fee
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10.5px] font-mono text-coolGray">New Principal</p>
                    <p className="font-mono text-base font-bold text-[#00E599] tabular-nums">
                      ${formatMoney(projectedPrincipal, 0)}
                    </p>
                    {bonusPreview > 0 && (
                      <p className="text-[10.5px] font-mono text-[#00B8FF] font-semibold">
                        +${formatMoney(bonusPreview)} bonus
                      </p>
                    )}
                  </div>
                </div>

                {isBonusOfferActive && (
                  <div className="rounded-xl bg-[#00E599]/10 border border-[#00E599]/35 px-3.5 py-2.5 flex items-center justify-between text-xs font-mono">
                    <span className="text-[#00E599] font-bold">+15% Extra Bonus Active</span>
                    <span className="text-white tabular-nums">
                      {Math.floor(bonusRemainingSec / 60)}m {String(bonusRemainingSec % 60).padStart(2, '0')}s left
                    </span>
                  </div>
                )}

                {/* Crypto-Only Asset / Network Selector */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-mono text-coolGray">
                      Select Crypto Asset / Network
                    </label>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[#00B8FF]">
                      <Coins className="w-3 h-3" />
                      Crypto Only
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CRYPTO_NETWORKS.map((net) => {
                      const active = networkId === net.id;
                      return (
                        <button
                          key={net.id}
                          type="button"
                          onClick={() => setNetworkId(net.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all ${
                            active
                              ? 'bg-[#00B8FF]/15 border-[#00B8FF]/60 text-white'
                              : 'bg-white/[0.03] border-white/[0.08] text-coolGray hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: net.color }}
                            />
                            <span className="text-xs font-bold font-mono">{net.asset}</span>
                          </div>
                          <p className="mt-0.5 text-[10px] font-mono opacity-80">
                            {net.network} · {net.feeLabel}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || numericAmount < 100}
                  className="btn-shimmer group w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-50 text-[#04110C] font-bold text-sm shadow-emerald-glow transition-all"
                >
                  <Zap className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Confirming Deposit...'
                      : `Confirm $${numericAmount.toLocaleString('en-US')} & Auto-Start Bot`}
                  </span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>

                <p className="text-[11px] font-mono text-coolGray/80 flex items-center justify-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00E599]" />
                  <span>Crypto settlement · Deposit stays withdrawable between sessions</span>
                </p>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
