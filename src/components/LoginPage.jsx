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
  CheckCircle2,
  RefreshCw,
  LogOut
} from 'lucide-react';
import LineSpiral from './LineSpiral.jsx';
import BrandLogo from './BrandLogo.jsx';
import { useFunding } from '../context/FundingContext.jsx';
import { supabase, getAuthRedirectUrl, isEmailVerifiedUser } from '../lib/supabase.js';

const BRAND_SPIRAL_COLORS = ['#f2f5ff', '#00E599', '#00B8FF'];

export default function LoginPage() {
  const {
    authModal,
    closeAuthModal,
    unverifiedEmail,
    setUnverifiedEmail,
    refreshAuthStatus,
    logoutUser,
    showToast
  } = useFunding();

  const initialMode = authModal === 'signup' ? 'signup' : 'login';
  const [mode, setMode] = useState(initialMode);
  const [verifyEmailAddr, setVerifyEmailAddr] = useState(unverifiedEmail || '');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const showVerifyScreen = Boolean(authModal === 'verify' || verifyEmailAddr || unverifiedEmail);
  const activeVerifyEmail = verifyEmailAddr || unverifiedEmail || email.trim().toLowerCase();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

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
        setError(signUpError.message);
        return;
      }

      if (data?.user && !isEmailVerifiedUser(data.user)) {
        setVerifyEmailAddr(cleanEmail);
        setUnverifiedEmail(cleanEmail);
        setInfoNotice('Verification link sent! Check your inbox (and spam folder).');
        return;
      }

      if (data?.session?.user && isEmailVerifiedUser(data.session.user)) {
        showToast('Account created and verified!', 'emerald');
        closeAuthModal();
      }
      return;
    }

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password
    });
    setSubmitting(false);

    if (signInError) {
      if (signInError.message.toLowerCase().includes('email not confirmed')) {
        setVerifyEmailAddr(cleanEmail);
        setUnverifiedEmail(cleanEmail);
        setError('Your email is not verified yet. Please verify your email before signing in.');
        return;
      }
      setError(signInError.message);
      return;
    }

    if (data?.user && !isEmailVerifiedUser(data.user)) {
      setVerifyEmailAddr(cleanEmail);
      setUnverifiedEmail(cleanEmail);
      return;
    }

    showToast('Signed in successfully.', 'emerald');
    closeAuthModal();
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfoNotice('');
    if (!supabase) {
      setError('Authentication backend is not configured.');
      return;
    }
    setSubmitting(true);
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getAuthRedirectUrl()
      }
    });
    setSubmitting(false);
    if (oauthErr) {
      setError(oauthErr.message);
    }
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
      setError(resetErr.message);
      return;
    }
    setInfoNotice('Password reset instructions sent to your email.');
  };

  const handleResendVerification = async () => {
    setError('');
    setInfoNotice('');
    if (!supabase || !activeVerifyEmail) {
      setError('Missing email address for resend.');
      return;
    }
    setResending(true);
    const { error: resendErr } = await supabase.auth.resend({
      type: 'signup',
      email: activeVerifyEmail,
      options: { emailRedirectTo: getAuthRedirectUrl() }
    });
    setResending(false);
    if (resendErr) {
      setError(resendErr.message);
      return;
    }
    setInfoNotice(`Verification email resent to ${activeVerifyEmail}.`);
  };

  const handleCheckVerified = async () => {
    setError('');
    setInfoNotice('');
    setChecking(true);
    const { verified, error: refreshErr } = await refreshAuthStatus();
    setChecking(false);
    if (refreshErr) {
      setError(refreshErr.message || 'Please click the link in your email first.');
      return;
    }
    if (!verified) {
      setError('Email is still unverified. Click the link in your inbox, then try again.');
    }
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

      {/* Overlay Top Bar (Theme switcher pill removed) */}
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

            {showVerifyScreen ? (
              <>
                <div className="mt-5 w-14 h-14 rounded-2xl bg-[#00E599]/15 border border-[#00E599]/35 flex items-center justify-center text-[#00E599]">
                  <Mail className="w-7 h-7" />
                </div>
                <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-white">
                  Verify your email
                </h1>
                <p className="mt-2 text-sm text-coolGray leading-relaxed">
                  We sent a verification link to{' '}
                  <strong className="text-white font-mono text-xs">{activeVerifyEmail}</strong>.
                  Confirm your email address before accessing your trading cabinet, deposits, or
                  withdrawals.
                </p>
              </>
            ) : (
              <>
                <h1 className="mt-5 font-display text-2xl sm:text-[1.7rem] font-bold tracking-tight text-white">
                  {mode === 'login' ? 'Welcome back' : 'Create your Funding ai account'}
                </h1>
                <p className="mt-1.5 text-sm text-coolGray">
                  {mode === 'login'
                    ? 'Sign in with your verified account to manage deposits and sessions.'
                    : 'Register and verify your email to unlock your +15% 30-minute first-login bonus.'}
                </p>
              </>
            )}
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
                className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#00B8FF]/15 border border-[#00B8FF]/30 text-xs text-[#7dd3fc] flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#00B8FF]" />
                <span>{infoNotice}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {showVerifyScreen ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleCheckVerified}
                disabled={checking}
                className="btn-shimmer w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-60 text-[#04110C] font-bold text-sm shadow-emerald-glow"
              >
                <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
                <span>{checking ? 'Checking status...' : "I've verified — check status"}</span>
              </button>

              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resending}
                className="w-full py-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-sm font-semibold text-white transition-colors"
              >
                {resending ? 'Sending link...' : 'Resend verification email'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setVerifyEmailAddr('');
                  setUnverifiedEmail(null);
                  setError('');
                  setInfoNotice('');
                  logoutUser();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-mono text-coolGray hover:text-white transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Use a different email / Sign out</span>
              </button>
            </div>
          ) : (
            <>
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
                      placeholder="you@gmail.com"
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

              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/[0.08]" />
                <span className="text-[11px] font-mono uppercase tracking-wider text-coolGray/75">
                  Or continue with
                </span>
                <span className="h-px flex-1 bg-white/[0.08]" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-sm font-semibold text-white transition-colors"
              >
                <span className="w-5 h-5 rounded-full bg-white text-[#07090E] text-[11px] font-bold flex items-center justify-center">
                  G
                </span>
                <span>Continue with Google</span>
              </button>
            </>
          )}

          <p className="mt-6 text-center text-[11px] font-mono text-coolGray/80 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00E599]" />
            <span>Supabase Auth · Email verification required</span>
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
}
