import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  ArrowRight,
  ArrowLeft,
  Coins,
  Copy,
  Check,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  Clock,
  RefreshCw,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';
import {
  CRYPTO_NETWORKS,
  DEPOSIT_PRESETS,
  MIN_DEPOSIT_USD,
  formatCountdown,
  formatMoney,
  getPlanForBalance,
  validateTxHash
} from '../data/fundingData.js';

const STATUS_BADGE = {
  pending: 'bg-amber-400/15 border-amber-400/40 text-amber-300',
  approved: 'bg-[#00E599]/15 border-[#00E599]/40 text-[#00E599]',
  confirmed: 'bg-[#00E599]/15 border-[#00E599]/40 text-[#00E599]',
  rejected: 'bg-rose-500/15 border-rose-500/35 text-rose-300'
};

export default function DepositModal() {
  const {
    depositModal,
    closeDepositModal,
    principalBalance,
    serverOffsetMs,
    isBonusOfferActive,
    bonusRemainingSec,
    depositRequests,
    pendingDeposit,
    submitPendingDeposit,
    refreshSnapshot,
    showToast
  } = useFunding();

  const [step, setStep] = useState(1); // 1: amount+network | 2: QR+address+txHash | 3: pending 5-min verify
  const [amountInput, setAmountInput] = useState(String(MIN_DEPOSIT_USD));
  const [networkId, setNetworkId] = useState(CRYPTO_NETWORKS[0].id);
  const [txHash, setTxHash] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [submittedDep, setSubmittedDep] = useState(null);
  const [error, setError] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (depositModal.open) {
      const preset = depositModal.presetAmount >= MIN_DEPOSIT_USD ? depositModal.presetAmount : MIN_DEPOSIT_USD;
      setAmountInput(String(preset));
      setNetworkId(CRYPTO_NETWORKS[0].id);
      setTxHash('');
      setCopied(false);
      setSubmitting(false);
      setError('');
      setSubmittedDep(null);
      setStep(pendingDeposit ? 3 : 1);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [depositModal.open, depositModal.presetAmount, pendingDeposit?.id]);

  // Live 1s countdown ticker for the 5-minute verification window
  useEffect(() => {
    if (!depositModal.open || step !== 3) return undefined;
    const ticker = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(ticker);
  }, [depositModal.open, step]);

  const numericAmount = Number(amountInput) || 0;
  const projectedPrincipal = principalBalance + Math.max(0, numericAmount);
  const projectedPlan = getPlanForBalance(projectedPrincipal);
  const bonusPreview =
    isBonusOfferActive && numericAmount >= MIN_DEPOSIT_USD
      ? Number((numericAmount * 0.15).toFixed(2))
      : 0;
  const selectedNetwork = useMemo(
    () => CRYPTO_NETWORKS.find((n) => n.id === networkId) || CRYPTO_NETWORKS[0],
    [networkId]
  );

  const txValidation = useMemo(
    () => validateTxHash(selectedNetwork.id, txHash, selectedNetwork.address),
    [selectedNetwork.id, selectedNetwork.address, txHash]
  );

  const activePending = submittedDep || pendingDeposit || null;
  const verifyRemainingSec = useMemo(() => {
    if (!activePending?.verification_expires_at) return 0;
    const exp = Date.parse(activePending.verification_expires_at);
    if (!Number.isFinite(exp)) return 0;
    return Math.max(0, Math.ceil((exp - (nowMs + serverOffsetMs)) / 1000));
  }, [activePending?.verification_expires_at, nowMs, serverOffsetMs]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedNetwork.address);
      setCopied(true);
      showToast(`${selectedNetwork.symbol} receiving address copied!`, 'emerald');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed — please select and copy the address manually.', 'amber');
    }
  };

  const handleContinueToPayment = (e) => {
    e.preventDefault();
    if (numericAmount < MIN_DEPOSIT_USD) {
      setError(`Minimum deposit is $${MIN_DEPOSIT_USD} to open the Starter plan.`);
      return;
    }
    setError('');
    setStep(2);
  };

  const handleSentPayment = async (e) => {
    e.preventDefault();
    if (!txValidation.valid) {
      setError(txValidation.message);
      return;
    }
    setError('');
    setSubmitting(true);
    const res = await submitPendingDeposit({
      amount: numericAmount,
      networkId: selectedNetwork.id,
      txHash: txHash.trim()
    });
    setSubmitting(false);
    if (res?.ok && res.deposit) {
      setSubmittedDep(res.deposit);
      setNowMs(Date.now());
      setStep(3);
    } else {
      // Never fake a PENDING countdown when submission fails — show clean user-friendly error only
      setError(
        res?.error ||
          'Could not submit your deposit request right now. Please try again in a moment or contact support.'
      );
    }
  };

  const handleRefreshStatus = async () => {
    setRefreshing(true);
    await refreshSnapshot();
    setRefreshing(false);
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
            className="relative w-full max-w-lg rounded-[28px] bg-[#0B101B] border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden my-auto max-h-[92vh] overflow-y-auto"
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

            {/* Step indicator bar */}
            <div className="px-6 sm:px-8 pt-6 pb-1 flex items-center gap-2">
              {[
                { id: 1, label: 'Amount & Network' },
                { id: 2, label: 'Send Crypto' },
                { id: 3, label: 'Verify (5m)' }
              ].map((s) => (
                <div key={s.id} className="flex items-center gap-2 flex-1">
                  <span
                    className={`w-6 h-6 rounded-full text-[11px] font-mono font-bold flex items-center justify-center border shrink-0 ${
                      step >= s.id
                        ? 'bg-[#00E599] border-[#00E599] text-[#04110C]'
                        : 'bg-white/[0.04] border-white/15 text-coolGray'
                    }`}
                  >
                    {s.id}
                  </span>
                  <span
                    className={`text-[10.5px] font-mono truncate hidden sm:inline ${
                      step >= s.id ? 'text-white' : 'text-coolGray'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              ))}
            </div>

            {step === 1 && (
              <form onSubmit={handleContinueToPayment} className="p-6 sm:p-8 pt-4 space-y-5">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#00E599]">
                    Direct Trust Wallet Deposit · From ${MIN_DEPOSIT_USD}
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-white">
                    Deposit to open your plan
                  </h3>
                  <p className="mt-1 text-xs text-coolGray">
                    Choose an amount and network. Credits are verified server-side after payment — never auto-credited without review.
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
                      min={MIN_DEPOSIT_USD}
                      step="1"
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

                {/* Live Tier Preview */}
                <div className="rounded-2xl bg-[#070B13] border border-[#00E599]/25 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-coolGray">
                      Tier Unlocked On Approval
                    </p>
                    <p className="mt-0.5 font-display text-lg font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#00E599]" />
                      {projectedPlan ? projectedPlan.name : `Minimum $${MIN_DEPOSIT_USD} required`}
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
                      {formatCountdown(bonusRemainingSec)} left
                    </span>
                  </div>
                )}

                {/* 7-Network Selector */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-mono text-coolGray">
                      Select Receiving Network (7 Supported)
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
                            <span className="text-xs font-bold font-mono">{net.symbol}</span>
                          </div>
                          <p className="mt-0.5 text-[10px] font-mono opacity-80 truncate">
                            {net.network}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={numericAmount < MIN_DEPOSIT_USD}
                  className="btn-shimmer group w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-50 text-[#04110C] font-bold text-sm shadow-emerald-glow transition-all"
                >
                  <span>Continue to {selectedNetwork.symbol} Address</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleSentPayment} className="p-6 sm:p-8 pt-4 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1 text-xs font-mono text-coolGray hover:text-white"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                  <span className="px-2.5 py-1 rounded-full bg-[#00B8FF]/15 border border-[#00B8FF]/35 font-mono text-[11px] font-semibold text-[#00B8FF]">
                    Send ${formatMoney(numericAmount)} on {selectedNetwork.symbol}
                  </span>
                </div>

                {/* Network QR Code */}
                <div className="flex flex-col items-center gap-3 rounded-2xl bg-[#070B13] border border-white/[0.1] p-5">
                  <div className="p-3 rounded-2xl bg-white shadow-lg">
                    <QRCodeSVG
                      value={selectedNetwork.address}
                      size={168}
                      level="M"
                      includeMargin={false}
                    />
                  </div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-coolGray">
                    {selectedNetwork.label} Receiving Address
                  </p>
                  <div className="w-full flex items-center gap-2 rounded-xl bg-[#0D1322] border border-white/10 px-3 py-2.5">
                    <code className="flex-1 text-[11px] font-mono text-white break-all select-all">
                      {selectedNetwork.address}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00E599]/15 hover:bg-[#00E599]/25 border border-[#00E599]/35 text-[#00E599] text-[11px] font-mono font-bold transition-colors"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                {/* Per-Network Warning */}
                <div className="rounded-xl bg-amber-400/10 border border-amber-400/35 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{selectedNetwork.warning}</p>
                </div>

                {/* Optional Tx Hash with wallet-address paste protection */}
                <div>
                  <label className="block text-xs font-mono text-coolGray mb-1.5">
                    Transaction Hash (Optional — you can submit before or after sending)
                  </label>
                  <input
                    type="text"
                    value={txHash}
                    onChange={(e) => {
                      setTxHash(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Paste on-chain Tx hash / signature (optional)"
                    aria-invalid={!txValidation.valid}
                    className={`w-full px-4 py-2.5 rounded-xl bg-[#070B13] border font-mono text-xs text-white placeholder:text-coolGray/45 outline-none transition-colors ${
                      !txValidation.valid
                        ? 'border-amber-400/70 focus:border-amber-400'
                        : 'border-white/[0.12] focus:border-[#00E599]'
                    }`}
                  />
                  {!txValidation.valid && (
                    <div className="mt-2 rounded-xl bg-amber-400/10 border border-amber-400/35 px-3 py-2 flex items-start gap-2 text-xs text-amber-200">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                      <span>{txValidation.message}</span>
                    </div>
                  )}
                  {error && txValidation.valid && (
                    <div className="mt-3 rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs font-mono text-rose-200 break-words">
                      <p className="font-bold text-rose-300 mb-0.5">Submission unsuccessful</p>
                      <p>{error}</p>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !txValidation.valid}
                  className="btn-shimmer w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-50 text-[#04110C] font-bold text-sm shadow-emerald-glow transition-all"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{submitting ? 'Saving Deposit Request...' : "I've Sent Payment (Submit Request)"}</span>
                </button>
              </form>
            )}

            {step === 3 && (
              <div className="p-6 sm:p-8 pt-4 space-y-5">
                <div className="rounded-2xl bg-[#070B13] border border-amber-400/35 p-6 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center mx-auto">
                    <Clock className="w-7 h-7" />
                  </div>
                  <span className="inline-block px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 font-mono text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                    Pending 5-min verification
                  </span>
                  <p className="font-mono text-3xl font-bold text-white tabular-nums">
                    {verifyRemainingSec > 0 ? formatCountdown(verifyRemainingSec) : '00:00'}
                  </p>
                  <p className="text-xs text-coolGray leading-relaxed max-w-sm mx-auto">
                    {activePending
                      ? `We received your $${formatMoney(activePending.amount_usd)} ${activePending.network_label} deposit submission. Your balance is credited atomically once verified on-chain or approved in the admin queue.`
                      : 'Your deposit is pending review. Check status below or refresh.'}
                  </p>
                  {(activePending?.wallet_address || activePending?.receiving_address) && (
                    <p className="text-[10.5px] font-mono text-coolGray break-all px-2">
                      To: {activePending.wallet_address || activePending.receiving_address}
                    </p>
                  )}
                  {activePending?.tx_hash && (
                    <p className="text-[11px] font-mono text-[#7dd3fc] break-all px-2">
                      Tx: {activePending.tx_hash}
                    </p>
                  )}

                  <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleRefreshStatus}
                      disabled={refreshing}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#00B8FF]/15 hover:bg-[#00B8FF]/25 border border-[#00B8FF]/40 text-[#00B8FF] text-xs font-semibold"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                      Refresh Status
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-semibold"
                    >
                      New Deposit
                    </button>
                  </div>
                </div>

                {/* Recent Deposit History */}
                {depositRequests?.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-coolGray">
                      Recent Deposit Submissions
                    </p>
                    <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                      {depositRequests.slice(0, 6).map((dep) => {
                        const badge = STATUS_BADGE[dep.status] || STATUS_BADGE.pending;
                        return (
                          <div
                            key={dep.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-[#070B13] border border-white/[0.06] px-3.5 py-2.5 text-xs font-mono"
                          >
                            <div className="min-w-0">
                              <p className="text-white font-bold">
                                ${formatMoney(dep.amount_usd)}{' '}
                                <span className="text-coolGray font-normal">· {dep.network}</span>
                              </p>
                              <p className="text-[10.5px] text-coolGray truncate">
                                {dep.plan_name} tier
                              </p>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase shrink-0 ${badge}`}
                            >
                              {dep.status === 'approved' || dep.status === 'confirmed' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : dep.status === 'rejected' ? (
                                <XCircle className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              {dep.status}
                              {dep.credited ? ' · credited' : ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={closeDepositModal}
                  className="w-full py-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white font-semibold text-sm transition-colors"
                >
                  Close &amp; Continue Browsing
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
