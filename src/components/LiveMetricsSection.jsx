import { motion } from 'framer-motion';
import { Coins, Layers, Timer, ShieldCheck } from 'lucide-react';
import { DEPOSIT_COINS } from '../data/fundingData.js';

const METRICS = [
  { icon: Layers, value: '8 Venues', label: 'Crypto Exchanges Scanned', accent: '#00E599' },
  { icon: Coins, value: '10 Coins', label: 'Supported Deposit Assets', accent: '#00B8FF' },
  { icon: Timer, value: '15–40 min', label: 'Configurable Tier Sessions', accent: '#00E599' },
  { icon: ShieldCheck, value: '0% Lockup', label: 'Withdraw Between Sessions', accent: '#00B8FF' }
];

export default function LiveMetricsSection() {
  return (
    <section className="relative py-14 sm:py-18 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5 mb-8">
          {METRICS.map(({ icon: Icon, value, label, accent }, idx) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: idx * 0.06 }}
              className="rounded-[22px] glass-panel glass-panel-hover p-6 text-center sm:text-left"
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center border border-white/10 mx-auto sm:mx-0"
                style={{ backgroundColor: `${accent}1A`, color: accent }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <p className="mt-4 font-mono text-2xl sm:text-[1.85rem] font-bold text-white tabular-nums tracking-tight">
                {value}
              </p>
              <p className="mt-1 text-sm text-coolGray">{label}</p>
            </motion.div>
          ))}
        </div>

        {/* 10 Supported Deposit Coins Row */}
        <div className="rounded-2xl bg-[#0C111C] border border-white/[0.07] px-5 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <span className="text-xs font-mono uppercase tracking-[0.18em] text-coolGray">
            Supported Crypto Assets
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {DEPOSIT_COINS.map((coin) => (
              <span
                key={coin.symbol}
                className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] font-mono text-[11px] font-bold"
                style={{ color: coin.color }}
              >
                {coin.symbol}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
