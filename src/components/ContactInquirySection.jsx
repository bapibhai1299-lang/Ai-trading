import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Send, CheckCircle2, Mail, MessageSquare, User, ShieldCheck } from 'lucide-react';
import { submitInquiry, logBackendError } from '../lib/supabase.js';
import { useFunding } from '../context/FundingContext.jsx';

const TOPICS = [
  'General Inquiry',
  'Plan & Tier Upgrade',
  'Crypto Deposit Help',
  'Withdrawal Question',
  'Partnership / Sovereign'
];

export default function ContactInquirySection() {
  const { user, showToast } = useFunding();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.name && !fullName) setFullName(user.name);
    if (user?.email && !email) setEmail(user.email);
  }, [user, fullName, email]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (message.trim().length < 5) {
      setError('Please include a short message (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    const { error: dbError } = await submitInquiry({
      fullName,
      email,
      topic,
      message,
      source: 'contact_section'
    });
    setSubmitting(false);

    if (dbError) {
      logBackendError('submitInquiry', dbError);
      setError('Could not send your inquiry right now. Please try again in a moment.');
      showToast('Failed to send inquiry. Please try again.', 'rose');
      return;
    }

    setSubmitted(true);
    setMessage('');
    showToast('Inquiry received! Saved securely to Funding ai.', 'emerald');
  };

  return (
    <section id="contact" className="relative py-16 sm:py-20 lg:py-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="rounded-[28px] glass-panel shadow-glass-card overflow-hidden grid lg:grid-cols-12"
        >
          {/* Left Copy Column */}
          <div className="lg:col-span-5 p-7 sm:p-9 bg-gradient-to-b from-[#0F172A]/90 to-[#090E18]/95 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col justify-between gap-6">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00E599] mb-3">
                Direct Support
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Send an inquiry
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-coolGray">
                Questions about plans, Sovereign personal manager onboarding, crypto deposits, or
                withdrawals? Submit your message and our team will respond directly.
              </p>
            </div>

            <div className="space-y-3 text-xs font-mono text-coolGray">
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <ShieldCheck className="w-4 h-4 text-[#00E599] shrink-0" />
                <span>Saved directly to encrypted Supabase backend</span>
              </div>
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <MessageSquare className="w-4 h-4 text-[#00B8FF] shrink-0" />
                <span>Priority routing for Elite &amp; Sovereign tiers</span>
              </div>
            </div>
          </div>

          {/* Right Form Column */}
          <div className="lg:col-span-7 p-7 sm:p-9">
            {submitted ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-4">
                <div className="w-14 h-14 rounded-full bg-[#00E599]/15 border border-[#00E599]/40 text-[#00E599] flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Inquiry Submitted
                </h3>
                <p className="text-sm text-coolGray max-w-sm">
                  Your message has been saved securely in our backend. We&apos;ll follow up at{' '}
                  <strong className="text-white">{email}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-2 px-6 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-semibold transition-colors"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono text-coolGray mb-1.5">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-coolGray absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Alex Morgan"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00E599] focus:ring-2 focus:ring-[#00E599]/20 text-sm text-white placeholder:text-coolGray/50 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-coolGray mb-1.5">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-coolGray absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00E599] focus:ring-2 focus:ring-[#00E599]/20 text-sm text-white placeholder:text-coolGray/50 outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono text-coolGray mb-1.5">
                    Topic
                  </label>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00E599] text-sm text-white outline-none"
                  >
                    {TOPICS.map((t) => (
                      <option key={t} value={t} className="bg-[#0B101B]">
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono text-coolGray mb-1.5">
                    Message
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us how we can help..."
                    className="w-full px-4 py-3 rounded-xl bg-[#070B13] border border-white/[0.12] focus:border-[#00E599] focus:ring-2 focus:ring-[#00E599]/20 text-sm text-white placeholder:text-coolGray/50 outline-none resize-none"
                  />
                </div>

                {error && (
                  <p className="text-xs font-mono text-rose-400">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-shimmer group w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-60 text-[#04110C] font-bold text-sm shadow-emerald-glow transition-all"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Sending...' : 'Submit Inquiry'}</span>
                </button>
              </form>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
