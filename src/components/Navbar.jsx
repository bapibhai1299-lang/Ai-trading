import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useScroll, useSpring } from 'framer-motion';
import { Menu, X, ArrowRight, LogOut, Wallet, Sparkles, ShieldCheck } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import { useFunding } from '../context/FundingContext.jsx';
import { formatMoney } from '../data/fundingData.js';

const NAV_ITEMS = [
  { label: 'How it works', type: 'scroll', target: '#how-it-works' },
  { label: 'Live spreads', type: 'scroll', target: '#live-spreads' },
  { label: 'Plans', type: 'scroll', target: '#plans' },
  { label: 'Bot runner', type: 'scroll', target: '#bot-runner' },
  { label: 'Security', type: 'info', target: 'security' },
  { label: 'FAQ', type: 'scroll', target: '#faq' }
];

export default function Navbar() {
  const {
    principalBalance,
    realizedProfitBalance,
    totalEquity,
    activeSessionUnrealizedPnl,
    isSignedIn,
    isAdmin,
    lastTick,
    activePlan,
    botStatus,
    user,
    openAuthModal,
    openAdminModal,
    logoutUser,
    openDepositModal,
    openWithdrawModal,
    openInfoModal,
    scrollToSection
  } = useFunding();

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [flashDir, setFlashDir] = useState(null);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    restDelta: 0.001
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Subtle green/red flash on balance pill when a fill lands
  useEffect(() => {
    if (!lastTick?.id) return undefined;
    setFlashDir(lastTick.dir);
    const t = setTimeout(() => setFlashDir(null), 900);
    return () => clearTimeout(t);
  }, [lastTick?.id, lastTick?.dir]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const handleNavAction = (item) => {
    setMobileOpen(false);
    if (item.type === 'scroll') {
      scrollToSection(item.target);
    } else if (item.type === 'info') {
      openInfoModal(item.target);
    }
  };

  const hasFunds = isSignedIn && (principalBalance > 0 || realizedProfitBalance > 0 || totalEquity > 0);
  const isSessionLive = botStatus === 'running' || botStatus === 'paused';

  const pillBorderClass =
    flashDir === 'up'
      ? 'border-[#00E599] shadow-[0_0_22px_rgba(0,229,153,0.45)] bg-[#00E599]/10'
      : flashDir === 'down'
      ? 'border-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.35)] bg-rose-500/10'
      : 'border-[#00E599]/30 hover:border-[#00E599]/60 bg-[#0F1420]';

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-[#07090E]/85 backdrop-blur-xl border-b border-white/[0.08] shadow-[0_8px_40px_rgba(0,0,0,0.45)]'
            : 'bg-[#07090E]/40 backdrop-blur-md border-b border-white/[0.04]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-[72px] gap-3">
            {/* Left: Brand Logo */}
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="flex items-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00E599] rounded-lg"
              aria-label="Funding ai Home"
            >
              <BrandLogo size={32} />
            </button>

            {/* Center: Navigation Links */}
            <nav className="hidden xl:flex items-center gap-0.5 rounded-full bg-white/[0.03] border border-white/[0.06] px-2 py-1.5 backdrop-blur-md">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleNavAction(item)}
                  className="px-3.5 py-1.5 text-[13px] font-medium text-[#CBD5E1] hover:text-white rounded-full transition-colors duration-200 hover:bg-white/[0.06]"
                >
                  {item.label}
                </button>
              ))}
            </nav>

            {/* Right: Live Equity Pill + Login + Deposit */}
            <div className="hidden lg:flex items-center gap-2.5 shrink-0">
              {hasFunds && (
                <button
                  type="button"
                  onClick={openWithdrawModal}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-mono text-white transition-all duration-300 ${pillBorderClass}`}
                  title={
                    isSessionLive
                      ? `Total equity = $${formatMoney(principalBalance)} principal + $${formatMoney(realizedProfitBalance)} realized profit ${
                          activeSessionUnrealizedPnl >= 0 ? '+' : '-'
                        }$${formatMoney(Math.abs(activeSessionUnrealizedPnl))} open net`
                      : `Principal: $${formatMoney(principalBalance)} · Realized Profit: $${formatMoney(realizedProfitBalance)}`
                  }
                >
                  <Wallet
                    className={`w-3.5 h-3.5 transition-colors ${
                      flashDir === 'down' ? 'text-rose-400' : 'text-[#00E599]'
                    }`}
                  />
                  <span
                    className={`font-bold tabular-nums transition-colors ${
                      flashDir === 'up'
                        ? 'text-[#00E599]'
                        : flashDir === 'down'
                        ? 'text-rose-300'
                        : 'text-white'
                    }`}
                  >
                    ${formatMoney(totalEquity)}
                  </span>
                  {isSessionLive && activeSessionUnrealizedPnl !== 0 && (
                    <span
                      className={`text-[10.5px] font-semibold tabular-nums ${
                        activeSessionUnrealizedPnl >= 0 ? 'text-[#00E599]' : 'text-rose-400'
                      }`}
                    >
                      {activeSessionUnrealizedPnl >= 0 ? '+' : '-'}$
                      {formatMoney(Math.abs(activeSessionUnrealizedPnl))}
                    </span>
                  )}
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      botStatus === 'running'
                        ? 'bg-[#00E599] animate-pulse'
                        : botStatus === 'cooldown'
                        ? 'bg-amber-300'
                        : 'bg-[#00B8FF]'
                    }`}
                  />
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={openAdminModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-semibold text-[#00B8FF] rounded-full border border-[#00B8FF]/35 bg-[#00B8FF]/10 hover:bg-[#00B8FF]/20 transition-all"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admin Queue
                </button>
              )}

              {user ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => scrollToSection('#bot-runner')}
                    className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full bg-[#0F1420] border border-white/10 hover:border-[#00B8FF]/40 transition-colors"
                    title="Jump to AI Bot Runner"
                  >
                    <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#00E599] to-[#00B8FF] text-[#07090E] text-xs font-bold flex items-center justify-center uppercase">
                      {user.name?.charAt(0) || 'T'}
                    </span>
                    <span className="text-xs font-mono text-white/90 max-w-[130px] truncate">
                      {user.email}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={logoutUser}
                    className="p-2 rounded-full border border-white/10 text-coolGray hover:text-white hover:border-white/25 transition-colors"
                    title="Sign out"
                    aria-label="Sign out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-4 py-2 text-[13px] font-medium text-white/90 hover:text-white rounded-full border border-white/[0.12] hover:border-white/25 bg-white/[0.02] hover:bg-white/[0.06] transition-all"
                >
                  Login
                </button>
              )}

              <button
                type="button"
                onClick={() => openDepositModal(activePlan?.deposit || 10)}
                className="btn-shimmer group inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#00E599] hover:bg-[#19f0a7] text-[#04110C] text-[13px] font-bold shadow-[0_0_24px_rgba(0,229,153,0.35)] hover:shadow-[0_0_36px_rgba(0,229,153,0.55)] transition-all active:scale-[0.97]"
              >
                <span>{hasFunds ? 'Add Deposit' : 'Deposit'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            {/* Mobile Controls */}
            <div className="flex lg:hidden items-center gap-2">
              {hasFunds && (
                <button
                  type="button"
                  onClick={openWithdrawModal}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-mono text-[11px] font-bold tabular-nums transition-all duration-300 ${pillBorderClass}`}
                  aria-label="Live wallet equity"
                >
                  <span className={flashDir === 'down' ? 'text-rose-300' : 'text-[#00E599]'}>
                    ${formatMoney(totalEquity)}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openDepositModal(activePlan?.deposit || 10)}
                className="px-3.5 py-2 rounded-full bg-[#00E599] text-[#04110C] text-xs font-bold shadow-[0_0_16px_rgba(0,229,153,0.3)]"
              >
                Deposit
              </button>
              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                className="p-2 rounded-xl border border-white/10 bg-[#0F1420]/80 text-white hover:bg-white/10 transition-colors"
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Scroll Progress Line */}
        <motion.div
          style={{ scaleX, transformOrigin: '0% 50%' }}
          className="h-[2px] w-full bg-gradient-to-r from-[#00E599] via-[#2CE6C5] to-[#00B8FF]"
        />
      </header>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-40 lg:hidden bg-[#07090E]/95 backdrop-blur-2xl pt-[86px] px-6 pb-10 flex flex-col justify-between overflow-y-auto"
          >
            <motion.nav
              initial={{ y: -18, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -12, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col gap-2"
            >
              {NAV_ITEMS.map((item, idx) => (
                <motion.button
                  key={item.label}
                  type="button"
                  onClick={() => handleNavAction(item)}
                  initial={{ x: -16, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.03 * idx }}
                  className="flex items-center justify-between px-4 py-3.5 rounded-2xl border border-white/[0.06] bg-[#0F1420]/70 text-left text-base font-medium text-white hover:border-[#00E599]/35"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-4 h-4 text-[#00E599]" />
                </motion.button>
              ))}
            </motion.nav>

            <div className="space-y-3 mt-6">
              {hasFunds && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openWithdrawModal();
                  }}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-[#0F1420] border border-[#00B8FF]/30 text-sm font-mono text-white"
                >
                  <span>{isSessionLive ? 'Live Equity (incl. net P&L)' : 'Wallet Balance'}</span>
                  <span className="text-[#00E599] font-bold tabular-nums">
                    ${formatMoney(totalEquity)}
                  </span>
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAdminModal();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-full border border-[#00B8FF]/35 bg-[#00B8FF]/10 text-[#00B8FF] font-mono text-xs font-bold"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Admin Queue
                </button>
              )}

              {user ? (
                <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-[#0F1420] border border-[#00E599]/30">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#00E599] to-[#00B8FF] text-[#07090E] text-sm font-bold flex items-center justify-center shrink-0">
                      {user.name?.charAt(0) || 'T'}
                    </span>
                    <div className="truncate">
                      <p className="text-sm font-semibold text-white truncate">{user.name}</p>
                      <p className="text-xs font-mono text-coolGray truncate">{user.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      logoutUser();
                      setMobileOpen(false);
                    }}
                    className="text-xs text-rose-400 font-medium px-2.5 py-1.5 rounded-lg border border-rose-400/20"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal('login');
                  }}
                  className="w-full py-3.5 rounded-full border border-white/15 bg-white/[0.04] text-white font-semibold text-sm"
                >
                  Login / Sign Up
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  openDepositModal(activePlan?.deposit || 10);
                }}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#00E599] text-[#04110C] font-bold text-sm shadow-emerald-glow"
              >
                <Sparkles className="w-4 h-4" />
                <span>Deposit &amp; Auto-Start Bot</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
