import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { INITIAL_SPREADS } from '../data/fundingData.js';
import { useFunding } from '../context/FundingContext.jsx';

const GROUPS = ['All', 'Top Spreads', 'Layer 1', 'DeFi'];

export default function LiveSpreadsBoard() {
  const { openDepositModal, activePlan, showToast } = useFunding();
  const [group, setGroup] = useState('All');
  const [spreads, setSpreads] = useState(INITIAL_SPREADS);

  useEffect(() => {
    const id = setInterval(() => {
      setSpreads((prev) =>
        prev.map((row) => {
          const jitter = (Math.random() - 0.48) * 0.06;
          const nextSpread = Math.min(1.45, Math.max(0.32, Number((row.spreadPct + jitter).toFixed(2))));
          const nextNet = Math.max(2.1, Number(((nextSpread - 0.14) * 10).toFixed(2)));
          return { ...row, spreadPct: nextSpread, onThousand: nextNet };
        })
      );
    }, 2600);
    return () => clearInterval(id);
  }, []);

  const visible = group === 'All' ? spreads : spreads.filter((s) => s.group === group);

  return (
    <section id="live-spreads" className="relative py-16 sm:py-20 lg:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8"
        >
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00B8FF] mb-3 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Live Market Feed
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white">
              Live spreads
            </h2>
            <p className="mt-2.5 text-coolGray max-w-xl text-[15px]">
              The cross-exchange board Funding ai monitors during a session: where each coin is
              cheaper and where it sells for more right now.
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {GROUPS.map((g) => {
              const active = group === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroup(g)}
                  className={`relative shrink-0 px-3.5 py-1.5 rounded-full text-xs font-mono font-semibold border transition-colors ${
                    active
                      ? 'text-[#04110C] border-[#00E599]'
                      : 'text-coolGray border-white/10 bg-[#0F1420]/70 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="spreads-filter-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#00E599]"
                    />
                  )}
                  <span className="relative z-10">{g}</span>
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Glass Table (Screenshot 3 aligned) */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.65 }}
          className="rounded-[26px] glass-panel shadow-glass-card overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11.5px] font-mono uppercase tracking-wider text-coolGray">
                  <th className="py-4 px-6 font-medium">Coin</th>
                  <th className="py-4 px-4 font-medium">Buy on → sell on</th>
                  <th className="py-4 px-4 font-medium">Spread</th>
                  <th className="py-4 px-6 font-medium text-right">On $1,000 (est.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {visible.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() =>
                      showToast(
                        `${row.coin}: Buy ${row.buyOn} → Sell ${row.sellOn} (${row.spreadPct.toFixed(2)}% live spread).`,
                        'cyan'
                      )
                    }
                    className="group cursor-pointer hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold border border-white/10 shrink-0"
                          style={{
                            backgroundColor: `${row.coinColor}1F`,
                            color: row.coinColor
                          }}
                        >
                          {row.coin.slice(0, 3)}
                        </span>
                        <div>
                          <span className="font-mono text-sm font-bold text-white block">
                            {row.coin}
                          </span>
                          <span className="text-[11px] text-coolGray">{row.name}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="inline-flex items-center gap-2 text-sm">
                        <span className="inline-flex items-center gap-1.5 font-medium text-white/90">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: row.buyColor }}
                          />
                          {row.buyOn}
                        </span>
                        <span className="text-coolGray">→</span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-white/90">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: row.sellColor }}
                          />
                          {row.sellOn}
                        </span>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="flex items-center gap-3 min-w-[160px]">
                        <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-[#00B8FF] to-[#00E599]"
                            animate={{ width: `${Math.min(100, row.spreadPct * 72)}%` }}
                            transition={{ duration: 0.55 }}
                          />
                        </div>
                        <span className="font-mono text-xs font-bold text-[#00E599] w-12 text-right tabular-nums">
                          {row.spreadPct.toFixed(2)}%
                        </span>
                      </div>
                    </td>

                    <td className="py-4 px-6 text-right">
                      <span className="font-mono text-sm font-bold text-[#00E599] tabular-nums">
                        +${row.onThousand.toFixed(2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 bg-white/[0.02] border-t border-white/[0.07]">
            <p className="text-xs text-coolGray font-mono">
              Click any pair for details · Live spreads indexed across 8 exchanges
            </p>
            <button
              type="button"
              onClick={() => openDepositModal(activePlan?.deposit || 1000)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00E599] hover:text-[#4bf5be] transition-colors group"
            >
              <span>Deposit to run AI bot</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
