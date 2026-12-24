import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Lock,
  Pause,
  CheckCircle2,
  ArrowRight,
  Wallet,
  History,
  Coins
} from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';
import { CRYPTO_NETWORKS, formatCountdown, formatMoney } from '../data/fundingData.js';

export default function WithdrawModal() {
  const {
    withdrawModalOpen,
    closeWithdrawModal,
    principalBalance,
    realizedProfitBalance,
    bonusBalance,
    availableToWithdraw,
    activePlan,
    botStatus,
    sessionRemainingSec,
    ledgerEntries,
    user,
    pauseBot,
    withdrawFunds,
    openDepositModal
  } = useFunding();

  const [amountInput, setAmountInput] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [networkId, setNetworkId] = useState(CRYPTO_NETWORKS[0].id);
  const [destination, setDestination] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [doneInfo, setDoneInfo] = useState(null);

  useEffect(() => {
    if (withdrawModalOpen) {
      setAmountInput(availableToWithdraw > 0 ? String(availableToWithdraw) : '');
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
  }, [withdrawModalOpen, availableToWithdraw, user?.email]);

  const isLocked = botStatus === 'running';
  const numericAmount = Number(amountInput) || 0;
  const previewFromProfit = Number(Math.min(Math.max(0, numericAmount), realizedProfitBalance).toFixed(2));
  const previewFromPrincipal = Number(Math.max(0, numericAmount - previewFromProfit).toFixed(2));
  const selectedNetwork =
    CRYPTO_NETWORKS.find((n) => n.id === networkId) || CRYPTO_NETWORKS[0];

  const setPercent = (pct) => {
    const val = Number(((availableToWithdraw * pct) / 100).toFixed(2));
    setAmountInput(String(val));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLocked) return;
    if (numericAmount <= 0 || numericAmount > availableToWithdraw) {
      setError('Enter an amount up to your available balance.');
      return;
    }
    setError('');
    setSubmitting(true);
    const res = await withdrawFunds(numericAmount, selectedNetwork.label, destination.trim(), contactEmail);
    setSubmitting(false);
    if (res?.ok) {
      setDoneInfo({
        amount: numericAmount,
        network: selectedNetwork.label,
        fromProfit: res.fromProfit || 0,
        fromPrincipal: res.fromPrincipal || 0
      });
      setDestination('');
    } else if (res?.error) {
      setError(res.error);
    }
  };

  return (
    <AnimatePresence>
      {withdrawModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeWithdrawModal();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 22, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-lg rounded-[28px] bg-[#0B101B] border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00B8FF] to-[#00E599]" />

            <button
              type="button"
              onClick={closeWithdrawModal}
              className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-coolGray hover:text-white flex items-center justify-center transition-colors"
              aria-label="Close withdraw modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 sm:p-8 space-y-5">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#00B8FF]">
                  Between-Session Crypto Withdrawal
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold text-white">
                  Withdraw crypto
                </h3>
                <p className="mt-1 text-xs text-coolGray">
                  Available to withdraw:{' '}
                  <strong className="text-[#00E599] font-mono">${formatMoney(availableToWithdraw)}</strong>
                  {activePlan ? ` · Current tier: ${activePlan.name}` : ''}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2 text-[11px] font-mono">
                  <span className="px-2.5 py-1 rounded-lg bg-[#070B13] border border-white/[0.07] text-coolGray">
                    Principal: <strong className="text-white">${formatMoney(principalBalance)}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#070B13] border border-white/[0.07] text-coolGray">
                    Realized Profit: <strong className="text-[#00E599]">+${formatMoney(realizedProfitBalance)}</strong>
                  </span>
                  {bonusBalance > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-[#070B13] border border-white/[0.07] text-coolGray">
                      Bonus: <strong className="text-[#00B8FF]">+${formatMoney(bonusBalance)}</strong>
                    </span>
                  )}
                </div>
              </div>

              {isLocked ? (
                <div className="rounded-2xl bg-amber-400/10 border border-amber-400/30 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="w-10 h-10 rounded-xl bg-amber-400/15 text-amber-300 flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </span>
                    <div>
                      <h4 className="font-display text-base font-bold text-white">
                        Withdrawal Locked During Active Session
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-amber-100/85">
                        Your deposit stays yours on every plan, but withdrawals are locked while a
                        session is actively running ({formatCountdown(sessionRemainingSec)} remaining).
                        Pause Bot or wait for the real-time session timer to finish.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={pauseBot}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#00B8FF] text-[#031018] text-xs font-bold"
                    >
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      Pause Bot Now
                    </button>
                  </div>
                </div>
              ) : availableToWithdraw <= 0 && !doneInfo ? (
                <div className="rounded-2xl bg-[#070B13] border border-white/[0.08] p-6 text-center space-y-4">
                  <Wallet className="w-10 h-10 text-coolGray mx-auto" />
                  <p className="text-sm text-coolGray">
                    Your available crypto balance is currently $0.00. Deposit $100+ in crypto to
                    unlock a plan and run automated sessions.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      closeWithdrawModal();
                      openDepositModal(100);
                    }}
                    className="px-6 py-2.5 rounded-full bg-[#00E599] text-[#04110C] text-xs font-bold"
                  >
                    Open Crypto Deposit
                  </button>
                </div>
              ) : doneInfo ? (
                <div className="rounded-2xl bg-[#070B13] border border-[#00E599]/30 p-6 text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-[#00E599] mx-auto" />
                  <h4 className="font-display text-xl font-bold text-white">
                    Withdrawal Submitted
                  </h4>
                  <p className="text-sm text-coolGray">
                    <strong className="text-white">${formatMoney(doneInfo.amount)}</strong> sent
                    via {doneInfo.network}. Deducted{' '}
                    <span className="text-[#00E599] font-mono">${formatMoney(doneInfo.fromProfit)}</span> profit &amp;{' '}
                    <span className="text-white font-mono">${formatMoney(doneInfo.fromPrincipal)}</span> principal.
                    Remaining available:{' '}
                    <strong className="text-[#00E599] font-mono">${formatMoney(availableToWithdraw)}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={closeWithdrawModal}
                    className="mt-2 px-6 py-2.5 rounded-full bg-[#00E599] text-[#04110C] text-xs font-bold"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-mono text-coolGray">Amount (USD Equivalent)</label>
                      <div className="flex gap-1.5">
                        {[25, 50, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setPercent(pct)}
                            className="px-2.5 py-0.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] font-mono text-[10.5px] text-white"
                          >
                            {pct === 100 ? 'Max' : `${pct}%`}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      max={availableToWithdraw}
                      value={amountInput}
                      onChange={(e) => {
                        setAmountInput(e.target.value);
                        setError('');
                      }}
                      className="w-full px-4 py-3 rounded-xl bg-[#070B13] border border-white/15 focus:border-[#00B8FF] font-mono text-lg font-bold text-white outline-none"
                    />
                    {numericAmount > 0 && numericAmount <= availableToWithdraw && (
                      <p className="mt-1.5 text-[11px] font-mono text-coolGray">
                        Ledger order: deducts{' '}
                        <strong className="text-[#00E599]">${formatMoney(previewFromProfit)}</strong> from Realized Profit,{' '}
                        <strong className="text-white">${formatMoney(previewFromPrincipal)}</strong> from Principal.
                      </p>
                    )}
                    {error && <p className="mt-1 text-xs font-mono text-rose-400">{error}</p>}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-mono text-coolGray">
                        Crypto Network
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
                            className={`py-2 px-2.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'bg-[#00B8FF]/15 border-[#00B8FF]/55 text-white'
                                : 'bg-white/[0.03] border-white/[0.08] text-coolGray hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-[11.5px] font-mono font-bold">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: net.color }}
                              />
                              <span>{net.asset}</span>
                            </div>
                            <p className="text-[10px] font-mono opacity-80">{net.network}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-coolGray mb-1.5">
                      Confirmation Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00B8FF] text-sm text-white placeholder:text-coolGray/45 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-coolGray mb-1.5">
                      Wallet Address ({selectedNetwork.network})
                    </label>
                    <input
                      type="text"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="Paste your crypto wallet address"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00B8FF] font-mono text-xs text-white placeholder:text-coolGray/45 outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-shimmer w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-60 text-[#04110C] font-bold text-sm shadow-emerald-glow"
                  >
                    <span>{submitting ? 'Processing...' : 'Confirm Crypto Withdrawal'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* Recent Ledger Entries */}
              {ledgerEntries?.length > 0 && (
                <div className="pt-4 border-t border-white/[0.08]">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-coolGray flex items-center gap-1.5 mb-2.5">
                    <History className="w-3.5 h-3.5" />
                    Double-Entry Ledger
                  </p>
                  <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-1">
                    {ledgerEntries.slice(0, 8).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between text-xs font-mono px-3 py-2 rounded-lg bg-[#070B13] border border-white/[0.05]"
                      >
                        <div className="truncate pr-2">
                          <span className="text-white capitalize">
                            {String(entry.entry_type || '').replace(/_/g, ' ')}
                          </span>
                          <span className="text-coolGray"> · {entry.bucket}</span>
                        </div>
                        <span
                          className={`font-bold shrink-0 ${
                            Number(entry.signed_amount) >= 0 ? 'text-[#00E599]' : 'text-rose-400'
                          }`}
                        >
                          {Number(entry.signed_amount) >= 0 ? '+' : '-'}$
                          {formatMoney(Math.abs(Number(entry.signed_amount)))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
