import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Play, Moon, Wallet } from 'lucide-react';
import { DEPOSIT_COINS } from '../data/fundingData.js';
import { useFunding } from '../context/FundingContext.jsx';

export default function HowItWorksSection() {
  const { openDepositModal, openWithdrawModal, scrollToSection } = useFunding();
  const [activeStep, setActiveStep] = useState(2);

  const steps = [
    {
      num: '01',
      title: 'Deposit from $10',
      description:
        'Choose BSC, ETH, SOL, TRX, ARB, BASE, or BTC via direct Trust Wallet transfer. What you deposit unlocks Starter ($10) through Sovereign ($10,000).',
      onAction: () => openDepositModal(10),
      visual: (
        <div className="flex flex-col items-center justify-center h-full gap-3">
          <div className="flex items-center -space-x-2">
            {DEPOSIT_COINS.slice(0, 5).map((coin) => (
              <span
                key={coin.symbol}
                className="w-9 h-9 rounded-full flex items-center justify-center font-mono text-[10px] font-bold text-white border-2 border-[#0D121D]"
                style={{ backgroundColor: coin.color }}
              >
                {coin.symbol.slice(0, 2)}
              </span>
            ))}
            <span className="w-9 h-9 rounded-full flex items-center justify-center font-mono text-[10px] font-bold text-white bg-white/10 border-2 border-[#0D121D]">
              +5
            </span>
          </div>
          <span className="font-mono text-xs text-coolGray">From $10</span>
        </div>
      )
    },
    {
      num: '02',
      title: 'Bot auto-starts',
      description:
        'One streamlined strategy with nothing complex to configure. Confirming your deposit immediately launches your first live session.',
      onAction: () => scrollToSection('#bot-runner'),
      visual: (
        <div className="flex flex-col items-center justify-center h-full gap-3">
          <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#07090E] text-sm font-bold shadow-[0_0_24px_rgba(255,255,255,0.2)]">
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Start session</span>
          </span>
          <span className="font-mono text-xs text-coolGray">Auto-runs on deposit</span>
        </div>
      )
    },
    {
      num: '03',
      title: 'Runs 15 to 40 minutes',
      description:
        'The bot scans 8 exchanges in real time and executes entries only when the spread beats the combined fee threshold.',
      onAction: () => scrollToSection('#bot-runner'),
      visual: (isActive) => (
        <div className="flex flex-col items-center justify-center h-full gap-2.5">
          <div className="relative w-16 h-16 flex items-center justify-center">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
              <motion.circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke={isActive ? '#00E599' : '#00B8FF'}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={163.4}
                animate={{ strokeDashoffset: isActive ? 98 : 112 }}
                transition={{ duration: 0.5 }}
              />
            </svg>
            <div className="text-center leading-none">
              <p className="font-mono text-xs font-bold text-white">06:30</p>
              <p className="text-[9px] text-coolGray">left</p>
            </div>
          </div>
          <span className="font-mono text-[11px] text-[#00E599]">● Running now</span>
        </div>
      )
    },
    {
      num: '04',
      title: 'A pause, then again',
      description:
        'From a 12 h pause on Starter to 1 h on Sovereign. Withdraw part or all of your balance anytime between sessions.',
      onAction: () => openWithdrawModal(),
      visual: (
        <div className="flex flex-col items-center justify-center h-full gap-2">
          <span className="w-9 h-9 rounded-full bg-white text-[#07090E] flex items-center justify-center">
            <Moon className="w-4 h-4 fill-current" />
          </span>
          <p className="font-mono text-base font-bold text-white tabular-nums tracking-wider">
            03:49:01
          </p>
          <span className="text-[11px] text-coolGray inline-flex items-center gap-1">
            <Wallet className="w-3 h-3 text-[#00B8FF]" />
            Withdraw anytime
          </span>
        </div>
      )
    }
  ];

  return (
    <section id="how-it-works" className="relative py-20 sm:py-24 lg:py-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading (Screenshot 1 aligned) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12"
        >
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00E599] mb-3">
              How It Works
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-[-0.03em] text-white">
              How a session goes
            </h2>
            <p className="mt-2.5 text-coolGray text-[15px] sm:text-base">
              Four steps, the same every time. Click any step to jump straight in.
            </p>
          </div>
          <button
            type="button"
            onClick={() => scrollToSection('#plans')}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 text-sm font-medium text-white/90 hover:text-[#00E599] transition-colors group"
          >
            <span>See all 6 plans</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </button>
        </motion.div>

        <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Desktop Connecting Line */}
          <div
            className="hidden lg:block absolute left-[12.5%] right-[12.5%] top-[198px] h-px bg-white/[0.1]"
            aria-hidden="true"
          >
            <motion.div
              className="h-full bg-gradient-to-r from-[#00E599] to-[#00B8FF]"
              animate={{ width: `${(activeStep / 3) * 100}%` }}
              transition={{ duration: 0.4, ease: 'easeInOut' }}
            />
          </div>

          {steps.map((step, idx) => {
            const isActive = activeStep === idx;
            return (
              <motion.button
                key={step.num}
                type="button"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
                onMouseEnter={() => setActiveStep(idx)}
                onClick={() => {
                  setActiveStep(idx);
                  step.onAction();
                }}
                className="text-center flex flex-col group focus:outline-none"
              >
                <div
                  className={`relative w-full h-[164px] rounded-[22px] p-5 border transition-all duration-300 overflow-hidden ${
                    isActive
                      ? 'bg-[#0F1626] border-[#00E599]/45 shadow-[0_18px_46px_-20px_rgba(0,229,153,0.3)] -translate-y-1'
                      : 'bg-[#0C111C] border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  {typeof step.visual === 'function' ? step.visual(isActive) : step.visual}
                </div>

                {/* Numbered Node */}
                <div className="relative z-10 mx-auto my-5">
                  <span
                    className={`w-9 h-9 rounded-full font-mono text-xs font-bold flex items-center justify-center border transition-all duration-300 ${
                      isActive
                        ? 'bg-[#07090E] border-[#00E599] text-[#00E599] shadow-[0_0_20px_rgba(0,229,153,0.45)] scale-110'
                        : 'bg-[#0B0F19] border-white/15 text-coolGray'
                    }`}
                  >
                    {step.num}
                  </span>
                </div>

                <h3 className="font-display text-lg font-bold text-white group-hover:text-[#00E599] transition-colors">
                  {step.title}
                </h3>
                <p className="mt-2 text-xs sm:text-[13.5px] leading-relaxed text-coolGray px-1">
                  {step.description}
                </p>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
