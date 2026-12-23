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
  Sparkles,
  CheckCircle2
} from 'lucide-react';
import LineSpiral from './LineSpiral.jsx';
import BrandLogo from './BrandLogo.jsx';
import { useFunding } from '../context/FundingContext.jsx';
import { supabase } from '../lib/supabase.js';

const SPIRAL_THEMES = {
  brand: {
    label: 'Emerald / Cyan',
    colors: ['#f2f5ff', '#00E599', '#00B8FF']
  },
  classic: {
    label: 'Cyber Blue',
    colors: ['#f2f5ff', '#7fb2ff', '#2f6bff']
  }
};

export default function LoginPage() {
  const { authModal, closeAuthModal, loginUser } = useFunding();
  const [mode, setMode] = useState(authModal === 'signup' ? 'signup' : 'login');
  const [themeKey, setThemeKey] = useState('brand');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }

    setSubmitting(true);

    if (supabase) {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: { full_name: name.trim() }
          }
        });
        setSubmitting(false);

        if (signUpError) {
          setError(signUpError.message);
          return;
        }

        if (data?.user && !data?.session) {
          setInfoNotice(
            'Account created! Please check your email inbox to confirm your address before signing in.'
          );
          setMode('login');
          return;
        }

        loginUser({
          id: data?.user?.id,
          name: name.trim(),
          email: email.trim().toLowerCase()
        });
        return;
      }

      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password
      });
      setSubmitting(false);

      if (signInError) {
        setError(signInError.message);
        return;
      }

      const displayName =
        data?.user?.user_metadata?.full_name ||
        email.split('@')[0].replace(/[._-]/g, ' ');
      loginUser({
        id: data?.user?.id,
        name: displayName.charAt(0).toUpperCase() + displayName.slice(1),
        email: data?.user?.email || email.trim().toLowerCase()
      });
      return;
    }

    setTimeout(() => {
      setSubmitting(false);
      const displayName =
        name.trim() || email.split('@')[0].replace(/[._-]/g, ' ');
      loginUser({
        name: displayName.charAt(0).toUpperCase() + displayName.slice(1),
        email: email.trim()
      });
    }, 550);
  };

  const handlePasswordReset = async () => {
    setError('');
    setInfoNotice('');
    if (!email.trim() || !email.includes('@')) {
      setError('Enter your email address first to reset your password.');
      return;
    }
    if (supabase) {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase()
      );
      if (resetErr) {
        setError(resetErr.message);
        return;
      }
    }
    setInfoNotice('Password reset instructions sent to your email.');
  };

  const handleQuickLogin = (provider = 'Account') => {
    setSubmitting(true);
    setError('');
    setTimeout(() => {
      setSubmitting(false);
      loginUser({
        name: 'Alex Morgan',
        email: provider === 'Google' ? 'alex.morgan@gmail.com' : 'trader@funding-ai.io'
      });
    }, 450);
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
          colors={SPIRAL_THEMES[themeKey].colors}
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
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-5 pb-2">
        <button
          type="button"
          onClick={closeAuthModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0B101B]/80 hover:bg-[#131C2E] border border-white/[0.12] text-sm font-medium text-white backdrop-blur-xl transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#00E599]" />
          <span>Back to Home</span>
        </button>

        <div className="hidden sm:flex items-center gap-1 p-1 rounded-full bg-[#0B101B]/75 border border-white/10 backdrop-blur-xl">
          {Object.entries(SPIRAL_THEMES).map(([key, val]) => (
            <button
              key={key}
              type="button"
              onClick={() => setThemeKey(key)}
              className={`px-3 py-1 rounded-full text-[11px] font-mono transition-colors ${
                themeKey === key ? 'bg-white/15 text-white' : 'text-coolGray hover:text-white'
              }`}
            >
              {val.label}
            </button>
          ))}
        </div>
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
                ? 'Access your deposit plan, live AI bot sessions, and withdrawals.'
                : 'Open your account and deposit from $100 to start automated sessions.'}
            </p>
          </div>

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
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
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

            <label className="flex items-center gap-2.5 text-xs text-coolGray cursor-pointer select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 rounded accent-[#00E599]"
              />
              <span>
                {mode === 'login'
                  ? 'Keep session saved in browser'
                  : 'I agree to the Terms of Service & Risk Disclosure'}
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="btn-shimmer group w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] disabled:opacity-70 text-[#04110C] font-bold text-sm shadow-emerald-glow mt-2"
            >
              <span>
                {submitting
                  ? 'Signing in...'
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

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleQuickLogin('Google')}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.1] text-xs font-semibold text-white transition-colors"
            >
              <span className="w-4 h-4 rounded-full bg-white text-[#07090E] text-[10px] font-bold flex items-center justify-center">
                G
              </span>
              Google
            </button>
            <button
              type="button"
              onClick={() => handleQuickLogin('Quick')}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#00B8FF]/10 hover:bg-[#00B8FF]/20 border border-[#00B8FF]/30 text-xs font-semibold text-[#7dd3fc] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#00B8FF]" />
              Quick Access
            </button>
          </div>

          <p className="mt-6 text-center text-[11px] font-mono text-coolGray/80 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00E599]" />
            <span>Encrypted session · Move mouse or click canvas for pulse</span>
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
}
