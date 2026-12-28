import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, X, Sparkles, ArrowRight, Send, CheckCircle2 } from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';
import { submitInquiry, logBackendError } from '../lib/supabase.js';

const QUICK_ANSWERS = [
  {
    q: 'How does deposit unlock a plan?',
    a: '$10 opens Starter, $100 Core, $500 Prime, $1,000 Private, $2,500 Elite, and $10,000 Sovereign — no separate subscription fee.'
  },
  {
    q: 'Can I withdraw anytime?',
    a: 'Yes! Withdraw any time between sessions (Idle, Paused, or Cooldown). Withdrawals pause only while a session is actively running.'
  },
  {
    q: 'How do I start the AI bot?',
    a: 'Click Deposit ($10+ in crypto), select your network, send via Trust Wallet, and submit your payment for 5-minute verification.'
  }
];

export default function SupportWidget() {
  const { user, openDepositModal, openWithdrawModal, scrollToSection, showToast } = useFunding();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('guide'); // 'guide' | 'inquiry'
  const [selected, setSelected] = useState(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.name && !fullName) setFullName(user.name);
    if (user?.email && !email) setEmail(user.email);
  }, [user, fullName, email]);

  const handleInquirySubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Enter your name.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Enter a valid email.');
      return;
    }
    if (message.trim().length < 5) {
      setError('Write at least 5 characters.');
      return;
    }

    setSending(true);
    const { error: dbError } = await submitInquiry({
      fullName,
      email,
      topic: 'Support Widget',
      message,
      source: 'support_widget'
    });
    setSending(false);

    if (dbError) {
      logBackendError('supportWidgetInquiry', dbError);
      setError('Could not submit your inquiry right now. Please try again in a moment.');
      return;
    }

    setSent(true);
    setMessage('');
    showToast('Inquiry saved securely to Funding ai.', 'emerald');
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ duration: 0.22 }}
            className="mb-3 w-[315px] sm:w-[340px] rounded-2xl bg-[#0C1220]/95 border border-white/[0.12] backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.75)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] bg-gradient-to-r from-[#00E599]/10 to-[#00B8FF]/10">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#00E599]/20 text-[#00E599] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-white leading-tight">Funding ai Assistant</p>
                  <p className="text-[10px] font-mono text-[#00E599] leading-tight">● Online</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-coolGray hover:text-white"
                aria-label="Close assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Tab Switch */}
            <div className="grid grid-cols-2 gap-1 p-1.5 bg-[#070B13] border-b border-white/[0.07]">
              {[
                { id: 'guide', label: 'Quick Guide' },
                { id: 'inquiry', label: 'Send Inquiry' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setSent(false);
                    setError('');
                  }}
                  className={`py-1.5 rounded-lg text-[11.5px] font-semibold transition-colors ${
                    tab === t.id
                      ? 'bg-[#00E599] text-[#04110C]'
                      : 'text-coolGray hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'guide' ? (
              <div className="p-4 space-y-3">
                <div className="space-y-2">
                  {QUICK_ANSWERS.map((item) => (
                    <button
                      key={item.q}
                      type="button"
                      onClick={() => setSelected(item)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                        selected?.q === item.q
                          ? 'bg-[#00E599]/15 border-[#00E599]/40 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-white/90 hover:border-white/20'
                      }`}
                    >
                      {item.q}
                    </button>
                  ))}
                </div>

                {selected && (
                  <motion.div
                    key={selected.q}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl bg-[#070B13] border border-[#00B8FF]/25 p-3 text-xs text-white/90 leading-relaxed"
                  >
                    {selected.a}
                  </motion.div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      openWithdrawModal();
                    }}
                    className="py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white"
                  >
                    Withdraw
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      scrollToSection('#bot-runner');
                    }}
                    className="py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white"
                  >
                    Bot Runner
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openDepositModal(10);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-[#00E599] text-[#04110C] text-xs font-bold"
                >
                  <span>Open Deposit Modal</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : sent ? (
              <div className="p-6 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#00E599] mx-auto" />
                <p className="text-sm font-bold text-white">Inquiry Saved</p>
                <p className="text-xs text-coolGray">
                  We received your message and saved it to our backend.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                >
                  Send Another
                </button>
              </div>
            ) : (
              <form onSubmit={handleInquirySubmit} className="p-4 space-y-2.5">
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3 py-2 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00E599] text-xs text-white placeholder:text-coolGray/50 outline-none"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3 py-2 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00E599] text-xs text-white placeholder:text-coolGray/50 outline-none"
                />
                <textarea
                  required
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="How can we help?"
                  className="w-full px-3 py-2 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00E599] text-xs text-white placeholder:text-coolGray/50 outline-none resize-none"
                />
                {error && <p className="text-[11px] font-mono text-rose-400">{error}</p>}
                <button
                  type="submit"
                  disabled={sending}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-60 text-[#04110C] text-xs font-bold"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Sending...' : 'Send Inquiry'}</span>
                </button>
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-12 h-12 rounded-full bg-white hover:bg-[#00E599] text-[#07090E] shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex items-center justify-center transition-colors ml-auto"
        aria-label="Open Funding ai support assistant"
      >
        {open ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
      </button>
    </div>
  );
}
