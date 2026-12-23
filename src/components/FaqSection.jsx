import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Minus } from 'lucide-react';
import { FAQ_ITEMS } from '../data/fundingData.js';

export default function FaqSection() {
  const [openId, setOpenId] = useState(FAQ_ITEMS[0].id);

  return (
    <section id="faq" className="relative py-20 sm:py-24 lg:py-28">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00E599] mb-3">
            FAQ
          </p>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.7rem] font-bold tracking-[-0.03em] text-white">
            Frequently asked questions
          </h2>
          <p className="mt-3 text-coolGray text-[15px] sm:text-base">
            Everything about Deposit-to-Plan tiers, auto-running bot sessions, fees, and withdrawals.
          </p>
        </motion.div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openId === item.id;
            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: idx * 0.05 }}
                className={`rounded-2xl border transition-colors overflow-hidden ${
                  isOpen
                    ? 'bg-[#0F1624] border-[#00E599]/35 shadow-[0_14px_40px_-20px_rgba(0,229,153,0.22)]'
                    : 'bg-[#0D121D]/90 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-5 text-left"
                  aria-expanded={isOpen}
                >
                  <div className="space-y-1">
                    <span className="inline-block font-mono text-[10.5px] uppercase tracking-wider text-[#00B8FF]">
                      {item.category}
                    </span>
                    <h3 className="font-display text-base sm:text-[1.08rem] font-semibold text-white">
                      {item.question}
                    </h3>
                  </div>

                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                      isOpen
                        ? 'bg-[#00E599] border-[#00E599] text-[#04110C]'
                        : 'bg-white/[0.04] border-white/15 text-coolGray'
                    }`}
                  >
                    {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="px-5 sm:px-6 pb-6 pt-1 text-sm sm:text-[15px] leading-relaxed text-coolGray border-t border-white/[0.05]">
                        {item.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
