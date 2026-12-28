import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ShieldCheck, CheckCircle2, XCircle, RefreshCw, Clock } from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';
import {
  listPendingDepositsAdminRpc,
  approveDepositRpc,
  rejectDepositRpc,
  logBackendError
} from '../lib/supabase.js';
import { formatCountdown, formatMoney } from '../data/fundingData.js';

export default function AdminQueueModal() {
  const { adminModalOpen, closeAdminModal, isAdmin, refreshSnapshot, showToast } = useFunding();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [error, setError] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: err } = await listPendingDepositsAdminRpc();
    setLoading(false);
    if (err) {
      logBackendError('listPendingDepositsAdmin', err);
      setError('Unable to load pending deposit queue right now. Please try again.');
      return;
    }
    setRows(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    if (adminModalOpen && isAdmin) {
      loadQueue();
      document.body.style.overflow = 'hidden';
      const ticker = setInterval(() => setNowMs(Date.now()), 1000);
      return () => {
        clearInterval(ticker);
        document.body.style.overflow = '';
      };
    }
    document.body.style.overflow = '';
    return undefined;
  }, [adminModalOpen, isAdmin, loadQueue]);

  const handleApprove = async (dep) => {
    setBusyId(dep.id);
    const { error: err } = await approveDepositRpc(dep.id);
    setBusyId(null);
    if (err) {
      logBackendError('approveDeposit', err);
      const msg = 'Could not approve this deposit right now. Please try again.';
      setError(msg);
      showToast(msg, 'rose');
      return;
    }
    showToast(`Approved $${formatMoney(dep.amount_usd)} deposit for ${dep.email || 'user'}.`, 'emerald');
    await loadQueue();
    await refreshSnapshot();
  };

  const handleReject = async (dep) => {
    setBusyId(dep.id);
    const { error: err } = await rejectDepositRpc(dep.id, 'Transfer not found on-chain');
    setBusyId(null);
    if (err) {
      logBackendError('rejectDeposit', err);
      const msg = 'Could not reject this deposit right now. Please try again.';
      setError(msg);
      showToast(msg, 'rose');
      return;
    }
    showToast('Deposit marked as rejected.', 'amber');
    await loadQueue();
  };

  if (!isAdmin) return null;

  return (
    <AnimatePresence>
      {adminModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAdminModal();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="relative w-full max-w-3xl rounded-[28px] bg-[#0B101B] border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden my-auto max-h-[88vh] flex flex-col"
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00E599] to-[#00B8FF]" />

            <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.08]">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#00E599]/15 text-[#00E599] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Admin Deposit Review Queue
                  </h3>
                  <p className="text-xs font-mono text-coolGray">
                    Atomic idempotent approval via Postgres RPC
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadQueue}
                  className="p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-coolGray hover:text-white"
                  aria-label="Refresh queue"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={closeAdminModal}
                  className="p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-coolGray hover:text-white"
                  aria-label="Close admin queue"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-3">
              {error && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-300 font-mono">
                  {error}
                </div>
              )}

              {!loading && rows.length === 0 ? (
                <div className="text-center py-12 text-sm text-coolGray">
                  No pending deposits awaiting review right now.
                </div>
              ) : (
                rows.map((dep) => {
                  const expMs = dep.verification_expires_at
                    ? Date.parse(dep.verification_expires_at)
                    : 0;
                  const remSec = Math.max(0, Math.ceil((expMs - nowMs) / 1000));
                  const busy = busyId === dep.id;

                  return (
                    <div
                      key={dep.id}
                      className="rounded-2xl bg-[#070B13] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-bold text-[#00E599]">
                            ${formatMoney(dep.amount_usd)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10.5px] font-mono text-white">
                            {dep.plan_name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#00B8FF]/15 text-[10.5px] font-mono text-[#00B8FF]">
                            {dep.network_label}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-amber-300">
                            <Clock className="w-3 h-3" />
                            {remSec > 0 ? formatCountdown(remSec) : 'Expired window'}
                          </span>
                        </div>
                        <p className="text-xs text-coolGray truncate">
                          User: <strong className="text-white">{dep.email || dep.user_id}</strong>
                        </p>
                        {(dep.wallet_address || dep.receiving_address) && (
                          <p className="text-[10.5px] font-mono text-coolGray truncate">
                            Wallet: {dep.wallet_address || dep.receiving_address}
                          </p>
                        )}
                        <p className="text-[11px] font-mono text-[#7dd3fc] truncate">
                          Tx: {dep.tx_hash || 'Not provided yet'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleApprove(dep)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-50 text-[#04110C] text-xs font-bold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReject(dep)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 disabled:opacity-50 text-rose-300 text-xs font-semibold"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
