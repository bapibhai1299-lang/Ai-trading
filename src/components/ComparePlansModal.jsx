import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle2 } from 'lucide-react';
import { PLANS } from '../data/fundingData.js';
import { useFunding } from '../context/FundingContext.jsx';

export default function ComparePlansModal() {
  const {
    compareModalOpen,
    closeCompareModal,
    openDepositModal,
    activePlan,
    isBonusOfferActive
  } = useFunding();

  useEffect(() => {
    if (compareModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [compareModalOpen]);

  const rows = [
    { label: 'Deposit Required', get: (p) => `$${p.deposit.toLocaleString('en-US')}` },
    { label: 'Daily Allocation', get: (p) => `${p.dailyAllocationPct}% of deposit` },
    { label: 'Session Length', get: (p) => `${p.sessionMinutes} min` },
    { label: 'Pause Between Sessions', get: (p) => `${p.pauseHours} hr` },
    { label: 'Fee on Profit', get: (p) => (p.profitFeePct === 0 ? '0% (No fee)' : `${p.profitFeePct}%`), accent: true },
    { label: 'Max Sessions / Day', get: (p) => `${p.maxSessionsPerDay}` },
    { label: 'Key Perk', get: (p) => p.perk }
  ];

  return (
    <AnimatePresence>
      {compareModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCompareModal();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="relative w-full max-w-5xl rounded-[28px] bg-[#0B101B] border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden my-auto max-h-[90vh] flex flex-col"
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00E599] via-[#2CE6C5] to-[#00B8FF]" />

            <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.08]">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#00E599]">
                  Side-by-Side Matrix
                </p>
                <h3 className="font-display text-2xl font-bold text-white">
                  Compare all 5 Funding ai tiers
                </h3>
              </div>
              <button
                type="button"
                onClick={closeCompareModal}
                className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-coolGray hover:text-white flex items-center justify-center"
                aria-label="Close comparison"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-auto p-6">
              <table className="w-full min-w-[780px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08]">
                    <th className="py-3 pr-4 font-mono text-xs uppercase text-coolGray w-44">
                      Feature
                    </th>
                    {PLANS.map((p) => {
                      const isCurrent = activePlan?.id === p.id;
                      return (
                        <th key={p.id} className="py-3 px-3">
                          <div className="flex items-center gap-1.5 font-display text-base font-bold text-white">
                            <span>{p.name}</span>
                            {isCurrent && <CheckCircle2 className="w-4 h-4 text-[#00E599]" />}
                          </div>
                          <p className="font-mono text-xs text-coolGray">
                            ${p.deposit.toLocaleString('en-US')}
                          </p>
                          {isBonusOfferActive && (
                            <p className="mt-0.5 font-mono text-[10px] font-bold text-[#00E599]">
                              +15% Extra Bonus
                            </p>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {rows.map((row) => (
                    <tr key={row.label}>
                      <td className="py-3.5 pr-4 text-xs font-mono text-coolGray">
                        {row.label}
                      </td>
                      {PLANS.map((p) => (
                        <td
                          key={p.id}
                          className={`py-3.5 px-3 text-xs font-mono font-medium ${
                            row.accent ? 'text-[#00E599] font-bold' : 'text-white/90'
                          }`}
                        >
                          {row.get(p)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td className="pt-5 pr-4 text-xs font-mono text-coolGray">Action</td>
                    {PLANS.map((p) => (
                      <td key={p.id} className="pt-5 px-2">
                        <button
                          type="button"
                          onClick={() => {
                            closeCompareModal();
                            openDepositModal(p.deposit);
                          }}
                          className={`w-full py-2 px-2 rounded-full text-xs font-bold transition-colors ${
                            p.id === 'private'
                              ? 'bg-[#00E599] text-[#04110C] hover:bg-[#19f0a7]'
                              : 'bg-white/[0.07] hover:bg-white/[0.14] text-white border border-white/10'
                          }`}
                        >
                          Deposit ${p.deposit.toLocaleString('en-US')}
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>

              <p className="mt-5 text-xs text-coolGray text-center">
                Your deposit stays yours on every plan. Withdraw any time between sessions.
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
