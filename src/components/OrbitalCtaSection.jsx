import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import { EXCHANGES } from '../data/fundingData.js';
import { useFunding } from '../context/FundingContext.jsx';

export default function OrbitalCtaSection() {
  const { openDepositModal, scrollToSection } = useFunding();

  return (
    <section className="relative py-16 sm:py-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 26 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="relative rounded-[32px] glass-panel shadow-glass-card px-6 py-16 sm:py-20 text-center overflow-hidden"
        >
          <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[340px] rounded-full bg-gradient-to-tr from-[#00E599]/20 via-[#00B8FF]/15 to-transparent blur-[110px]" />

          {/* Orbital Emblem with 8 Exchanges (Screenshot 6 aligned) */}
          <div className="relative mx-auto w-[220px] h-[220px] flex items-center justify-center mb-8">
            <div className="absolute inset-0 rounded-full border border-white/[0.08]" />
            <div className="absolute inset-9 rounded-full border border-[#00E599]/20" />

            <div className="absolute inset-0 animate-orbit-slow">
              {EXCHANGES.map((ex, i) => {
                const angle = (i / EXCHANGES.length) * Math.PI * 2;
                const radius = 108;
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;
                return (
                  <div
                    key={ex.id}
                    style={{ transform: `translate(${x}px, ${y}px)` }}
                    className="absolute top-1/2 left-1/2 -ml-4 -mt-4 w-8 h-8 rounded-xl bg-[#0D1320] border border-white/15 shadow-lg flex items-center justify-center"
                    title={ex.name}
                  >
                    <span
                      className="font-mono text-[9.5px] font-bold animate-orbit-reverse"
                      style={{ color: ex.color }}
                    >
                      {ex.symbol}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="relative z-10 w-20 h-20 rounded-full bg-[#090E18] border border-[#00E599]/40 shadow-[0_0_40px_rgba(0,229,153,0.3)] flex items-center justify-center">
              <BrandLogo size={42} showWordmark={false} />
            </div>
          </div>

          <h2 className="relative z-10 font-display text-3xl sm:text-5xl font-bold tracking-[-0.035em] text-white">
            Start with <span className="font-mono text-gradient-brand">$100.</span>
          </h2>
          <p className="relative z-10 mt-4 text-coolGray max-w-xl mx-auto text-[15px] sm:text-base leading-relaxed">
            Deposit crypto, watch the AI Bot auto-start your real-time session, and withdraw what is
            not in an active session whenever you like.
          </p>

          <div className="relative z-10 mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => openDepositModal(100)}
              className="btn-shimmer group w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] text-[#04110C] font-bold text-[15px] shadow-emerald-glow hover:shadow-emerald-glow-lg transition-all"
            >
              <span>Deposit &amp; Auto-Start</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('#plans')}
              className="w-full sm:w-auto inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-[#111827] hover:bg-[#1A2438] text-white font-semibold text-[15px] border border-white/[0.12] hover:border-[#00B8FF]/40 transition-colors"
            >
              See plans
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
