import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import LineSpiral from './LineSpiral.jsx';
import BrandLogo from './BrandLogo.jsx';
import { useFunding } from '../context/FundingContext.jsx';
import { supabase, getAuthRedirectUrl, ensureProfileRow, logBackendError } from '../lib/supabase.js';

const BRAND_SPIRAL_COLORS = ['#f2f5ff', '#00E599', '#00B8FF'];

export default function LoginPage() {
  const { authModal, closeAuthModal, showToast } = useFunding();

  const [mode, setMode] = useState(authModal === 'signup' ? 'signup' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [pendingResendEmail, setPendingResendEmail] = useState('');
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');
    setPendingResendEmail('');

    if (!supabase) {
      setError('Authentication backend is not configured. Check Supabase environment variables.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!acceptedTerms) {
        setError('Please agree to the Terms of Service & Risk Disclosure to continue.');
        return;
      }
    }

    setSubmitting(true);

    if (mode === 'signup') {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: name.trim() },
          emailRedirectTo: getAuthRedirectUrl()
        }
      });
      setSubmitting(false);

      if (signUpError) {
        logBackendError('signUp', signUpError);
        const msg = String(signUpError.message || '').toLowerCase();
        setError(
          msg.includes('already registered') || msg.includes('already exists')
            ? 'An account with this email already exists. Please sign in instead.'
            : 'Could not create your account right now. Please check your details and try again.'
        );
        return;
      }

      // Ensure public.profiles row exists immediately on sign-up
      if (data?.user) {
        await ensureProfileRow(data.user, name.trim());
      }

      // When email confirmation is OFF in Supabase, a live session returns immediately → route straight into cabinet
      if (data?.session) {
        showToast(
          'Congratulations — you created your first account on Funding AI! Thanks for joining.',
          'emerald'
        );
        closeAuthModal();
        return;
      }

      // Non-blocking welcome notice if Confirm email is still enabled in Supabase Dashboard
      setPendingResendEmail(cleanEmail);
      setInfoNotice(
        'Congratulations — you created your first account on Funding AI! Thanks for joining. Turn off "Confirm email" in Supabase Auth settings for instant login, or click the link in your inbox.'
      );
      setMode('login');
      return;
    }

    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password
    });
    setSubmitting(false);

    if (signInError) {
      logBackendError('signInWithPassword', signInError);
      const msg = String(signInError.message || '').toLowerCase();
      if (msg.includes('invalid login credentials')) {
        setError('Invalid email or password. Please check your credentials and try again.');
        return;
      }
      if (msg.includes('email not confirmed')) {
        setPendingResendEmail(cleanEmail);
        setInfoNotice(
          'Please check your inbox for a confirmation link before signing in.'
        );
        return;
      }
      setError('Could not sign in right now. Please try again in a moment.');
      return;
    }

    if (signInData?.user) {
      await ensureProfileRow(signInData.user);
    }

    showToast('Welcome back to Funding AI.', 'emerald');
    closeAuthModal();
  };

  const handlePasswordReset = async () => {
    setError('');
    setInfoNotice('');
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter your email address first to reset your password.');
      return;
    }
    if (!supabase) {
      setError('Authentication backend is not configured.');
      return;
    }
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: getAuthRedirectUrl()
    });
    if (resetErr) {
      logBackendError('resetPasswordForEmail', resetErr);
      setError('Could not send password reset instructions right now. Please try again.');
      return;
    }
    setInfoNotice('Password reset instructions sent to your email.');
  };

  const handleResendWelcome = async () => {
    if (!supabase || !pendingResendEmail) return;
    setResending(true);
    setError('');
    const { error: resendErr } = await supabase.auth.resend({
      type: 'signup',
      email: pendingResendEmail,
      options: { emailRedirectTo: getAuthRedirectUrl() }
    });
    setResending(false);
    if (resendErr) {
      logBackendError('resend', resendErr);
      setError('Could not resend the confirmation email right now. Please try again.');
      return;
    }
    setInfoNotice(`Confirmation email resent to ${pendingResendEmail}.`);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="fixed inset-0 z-[100] bg-[#05070D] overflow-y-auto flex flex-col"
    >
      {/* Interactive WebGL2 LineSpiral Background */}
      <div className="fixed inset-0 z-0 pointer-events-auto">
        <LineSpiral
          colors={BRAND_SPIRAL_COLORS}
          lines={6}
          layers={3}
          twist={1.05}
          speed={0.85}
          spin={0.18}
          thickness={1.05}
          warp={0.48}
          streaks={0.68}
          depth={1.1}
          blur={0.35}
          glow={0.78}
          brightness={0.95}
          fade={0.15}
          colorSpread={1.15}
          colorSpeed={0.18}
          mouseInteraction={true}
          mouseStrength={1.2}
          clickBurst={true}
          intro={true}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(7,9,14,0.68) 0%, rgba(7,9,14,0.38) 55%, rgba(5,7,13,0.72) 100%)'
          }}
        />
      </div>

      {/* Overlay Top Bar */}
      <div className="relative z-10 flex items-center justify-start px-4 sm:px-8 pt-5 pb-2">
        <button
          type="button"
          onClick={closeAuthModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0B101B]/80 hover:bg-[#131C2E] border border-white/[0.12] text-sm font-medium text-white backdrop-blur-xl transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#00E599]" />
          <span>Back to Home</span>
        </button>
      </div>

      {/* Centered Auth Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-[440px] rounded-[28px] bg-[#0A0F1A]/80 border border-white/[0.12] backdrop-blur-2xl shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)] p-7 sm:p-9"
        >
          <div className="flex flex-col items-center text-center mb-7">
            <BrandLogo size={38} />
            <h1 className="mt-5 font-display text-2xl sm:text-[1.7rem] font-bold tracking-tight text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your Funding ai account'}
            </h1>
            <p className="mt-1.5 text-sm text-coolGray">
              {mode === 'login'
                ? 'Sign in with your email and password to manage deposits and sessions.'
                : 'Start from $10 in seconds with simple email & password access.'}
            </p>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300"
              >
                {error}
              </motion.div>
            )}
            {infoNotice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mb-4 px-3.5 py-3 rounded-xl bg-[#00B8FF]/15 border border-[#00B8FF]/30 text-xs text-[#7dd3fc] space-y-2"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#00B8FF] mt-0.5" />
                  <span>{infoNotice}</span>
                </div>
                {pendingResendEmail && (
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendWelcome}
                    className="ml-6 text-[11px] font-mono underline text-white hover:text-[#00E599] disabled:opacity-60"
                  >
                    {resending ? 'Resending...' : 'Resend confirmation email'}
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Auth Mode Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-full bg-white/[0.05] border border-white/[0.08] mb-6">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'signup', label: 'Create Account' }
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setError('');
                    setInfoNotice('');
                  }}
                  className={`relative py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors ${
                    active ? 'text-[#04110C]' : 'text-coolGray hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#00E599]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <AnimatePresence initial={false}>
              {mode === 'signup' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <label className="block text-xs font-mono text-coolGray mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-coolGray absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#070B13]/85 border border-white/[0.1] focus:border-[#00E599] focus:ring-2 focus:ring-[#00E599]/20 text-sm text-white placeholder:text-coolGray/50 outline-none"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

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
                  autoComplete="email"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#070B13]/85 border border-white/[0.1] focus:border-[#00E599] focus:ring-2 focus:ring-[#00E599]/20 text-sm text-white placeholder:text-coolGray/50 outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-mono text-coolGray">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    className="text-[11.5px] text-[#00B8FF] hover:text-[#56d0ff]"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-coolGray absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#070B13]/85 border border-white/[0.1] focus:border-[#00E599] focus:ring-2 focus:ring-[#00E599]/20 text-sm text-white placeholder:text-coolGray/50 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-coolGray hover:text-white"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <label className="flex items-start gap-2.5 text-xs text-coolGray cursor-pointer select-none">
                <input
                  type="checkbox"
                  required
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded accent-[#00E599]"
                />
                <span>I agree to the Terms of Service &amp; Risk Disclosure</span>
              </label>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-shimmer group w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-70 text-[#04110C] font-bold text-sm shadow-emerald-glow mt-2"
            >
              <span>
                {submitting
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'login'
                  ? 'Sign In to Cabinet'
                  : 'Create Account'}
              </span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </form>

          <p className="mt-6 text-center text-[11px] font-mono text-coolGray/80 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00E599]" />
            <span>Encrypted email &amp; password session</span>
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
}
