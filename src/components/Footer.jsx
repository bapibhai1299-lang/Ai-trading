import { ArrowUp } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import { DEPOSIT_COINS, EXCHANGES, FOOTER_COLUMNS } from '../data/fundingData.js';
import { useFunding } from '../context/FundingContext.jsx';

export default function Footer() {
  const {
    scrollToSection,
    openDepositModal,
    openWithdrawModal,
    openCompareModal,
    openAuthModal,
    openInfoModal,
    resetAccount
  } = useFunding();

  const handleFooterLink = (link) => {
    switch (link.type) {
      case 'scroll':
        scrollToSection(link.target);
        break;
      case 'deposit':
        openDepositModal(link.target || 100);
        break;
      case 'withdraw':
        openWithdrawModal();
        break;
      case 'compare':
        openCompareModal();
        break;
      case 'auth':
        openAuthModal(link.target || 'login');
        break;
      case 'info':
        openInfoModal(link.target);
        break;
      case 'reset':
        resetAccount();
        break;
      default:
        break;
    }
  };

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <footer id="footer" className="relative border-t border-white/[0.08] bg-[#05070B] pt-16 pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 pb-14 border-b border-white/[0.07]">
          {/* Brand Summary */}
          <div className="lg:col-span-4 space-y-5">
            <button
              type="button"
              onClick={scrollToTop}
              className="focus:outline-none"
              aria-label="Funding ai Back to top"
            >
              <BrandLogo size={34} />
            </button>
            <p className="text-sm text-coolGray leading-relaxed max-w-sm">
              Deposit-to-Plan AI trading bot sessions across eight crypto exchanges. No
              subscriptions — a fee strictly on profit.
            </p>

            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-coolGray/75 mb-2.5">
                Monitors 8 exchanges
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EXCHANGES.map((ex) => (
                  <span
                    key={ex.id}
                    className="px-2 py-1 rounded-md bg-[#0F1420] border border-white/[0.08] font-mono text-[10px] font-bold"
                    style={{ color: ex.color }}
                    title={ex.name}
                  >
                    {ex.symbol}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-coolGray/75 mb-2.5">
                Crypto deposits
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DEPOSIT_COINS.slice(0, 6).map((coin) => (
                  <span
                    key={coin.symbol}
                    className="px-2 py-1 rounded-md bg-[#0F1420] border border-white/[0.08] font-mono text-[10px] font-semibold"
                    style={{ color: coin.color }}
                  >
                    {coin.symbol}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 5 Columns (Screenshot 7 aligned) */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-7">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title}>
                <h4 className="font-display text-sm font-bold text-white mb-4">
                  {col.title}
                </h4>
                <ul className="space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <button
                        type="button"
                        onClick={() => handleFooterLink(link)}
                        className="text-left text-[13px] text-coolGray hover:text-[#00E599] transition-colors"
                      >
                        {link.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Risk & Transparency Notice */}
        <div className="py-6 border-b border-white/[0.06]">
          <p className="text-[11.5px] leading-relaxed text-coolGray/75">
            <strong className="text-coolGray">Transparency Notice:</strong> Funding ai manages
            crypto-only deposit tiers, real-time UTC-locked session timers, live market spread
            telemetry, and session history stored locally in your browser (<code className="font-mono">localStorage</code>).
            Digital asset trading involves risk; review the Risk Disclosure before starting any session.
          </p>
        </div>

        {/* Copyright Row */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-xs font-mono text-coolGray/80">
            <span>© 2026 Funding ai.</span>
            <span className="hidden sm:inline text-white/20">·</span>
            <span>Prices in US dollars</span>
            <span className="hidden sm:inline text-white/20">·</span>
            <span>Fee only on profit</span>
          </div>

          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0F1420] hover:bg-[#00E599] text-white hover:text-[#04110C] border border-white/10 hover:border-[#00E599] transition-all"
            aria-label="Scroll back to top"
            title="Back to top"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </footer>
  );
}
