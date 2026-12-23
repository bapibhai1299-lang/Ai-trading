import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Percent,
  Clock,
  Wallet,
  ArrowUpRight
} from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';

export default function AiAdvantageSection() {
  const { openInfoModal, openDepositModal, openWithdrawModal, scrollToSection } = useFunding();

  return (
    <section id="ai-edge" className="relative py-20 sm:py-24 lg:py-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="max-w-3xl mb-12"
        >
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00E599] mb-3">
            Why Funding ai
          </p>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-[-0.03em] text-white">
            Built for clarity, control, and{' '}
            <span className="text-gradient-brand">clean sessions</span>
          </h2>
          <p className="mt-3 text-coolGray text-[15px] sm:text-base">
            Simple deposit-to-plan tiers with transparent profit-only fees, built-in cooldown
            discipline, and full principal access between sessions.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-6">
          {/* Card 1 */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.55 }}
            className="md:col-span-7 rounded-[26px] glass-panel glass-panel-hover p-6 sm:p-8 flex flex-col justify-between"
          >
            <div>
              <div className="w-11 h-11 rounded-2xl bg-[#00E599]/15 border border-[#00E599]/30 flex items-center justify-center text-[#00E599]">
                <Percent className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-white">
                Fee only on profit — down to 0%
              </h3>
              <p className="mt-2 text-sm sm:text-[15px] text-coolGray max-w-lg leading-relaxed">
                Never pay a monthly subscription to keep a bot running. Core starts at a 10% profit
                fee and Sovereign drops it completely to 0%.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {[
                { name: 'Core', fee: '10%' },
                { name: 'Prime', fee: '7%' },
                { name: 'Private', fee: '5%' },
                { name: 'Elite', fee: '3%' },
                { name: 'Sovereign', fee: '0%' }
              ].map((t) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => scrollToSection('#plans')}
                  className="px-3.5 py-2 rounded-xl bg-[#080C15] border border-white/[0.08] hover:border-[#00E599]/40 font-mono text-xs transition-colors"
                >
                  <span className="text-coolGray">{t.name}:</span>{' '}
                  <strong className={t.fee === '0%' ? 'text-[#00E599]' : 'text-white'}>
                    {t.fee}
                  </strong>
                </button>
              ))}
            </div>
          </motion.div>

          {/* Card 2 */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="md:col-span-5 rounded-[26px] glass-panel glass-panel-hover p-6 sm:p-8 flex flex-col justify-between"
          >
            <div>
              <div className="w-11 h-11 rounded-2xl bg-[#00B8FF]/15 border border-[#00B8FF]/30 flex items-center justify-center text-[#00B8FF]">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-white">
                Timed auto-sessions
              </h3>
              <p className="mt-2 text-sm text-coolGray leading-relaxed">
                Confirming a deposit immediately starts your bot session for 20 to 40 minutes, with
                built-in pauses between runs so you always stay in control.
              </p>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection('#bot-runner')}
              className="mt-6 self-start inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#00B8FF] hover:text-[#66d6ff]"
            >
              <span>Inspect Bot Runner</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </motion.div>

          {/* Card 3 */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className="md:col-span-5 rounded-[26px] glass-panel glass-panel-hover p-6 sm:p-8 flex flex-col justify-between"
          >
            <div>
              <div className="w-11 h-11 rounded-2xl bg-[#00E599]/15 border border-[#00E599]/30 flex items-center justify-center text-[#00E599]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-white">
                Epoch-locked session integrity
              </h3>
              <p className="mt-2 text-sm text-coolGray leading-relaxed">
                Every session and cooldown timer is anchored to UTC timestamps and persisted
                locally in your browser so reloads never skip or alter active clocks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openInfoModal('security')}
              className="mt-6 self-start inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#00E599] hover:text-[#4bf5be]"
            >
              <span>Read Security Overview</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </motion.div>

          {/* Card 4 */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.55, delay: 0.16 }}
            className="md:col-span-7 rounded-[26px] glass-panel glass-panel-hover p-6 sm:p-8 flex flex-col justify-between"
          >
            <div>
              <div className="w-11 h-11 rounded-2xl bg-[#00B8FF]/15 border border-[#00B8FF]/30 flex items-center justify-center text-[#00B8FF]">
                <Wallet className="w-5 h-5" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-white">
                Withdraw anytime between sessions
              </h3>
              <p className="mt-2 text-sm sm:text-[15px] text-coolGray max-w-lg leading-relaxed">
                No lockups on your principal. Withdrawals are guarded solely while a session is
                actively running — pause or complete the run to withdraw immediately.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => openDepositModal(500)}
                className="px-4 py-2 rounded-full bg-[#00E599] text-[#04110C] text-xs font-bold"
              >
                Try Deposit Flow
              </button>
              <button
                type="button"
                onClick={openWithdrawModal}
                className="px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white text-xs font-semibold"
              >
                Open Withdraw Modal
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
