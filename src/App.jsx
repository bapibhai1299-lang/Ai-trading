import { AnimatePresence } from 'framer-motion';
import { Analytics } from '@vercel/analytics/react';
import { FundingProvider, useFunding } from './context/FundingContext.jsx';
import Navbar from './components/Navbar.jsx';
import HeroSection from './components/HeroSection.jsx';
import TrustMarquee from './components/TrustMarquee.jsx';
import HowItWorksSection from './components/HowItWorksSection.jsx';
import LiveSpreadsBoard from './components/LiveSpreadsBoard.jsx';
import BotRunnerSection from './components/BotRunnerSection.jsx';
import PlansSection from './components/PlansSection.jsx';
import AiAdvantageSection from './components/AiAdvantageSection.jsx';
import LiveMetricsSection from './components/LiveMetricsSection.jsx';
import FaqSection from './components/FaqSection.jsx';
import ContactInquirySection from './components/ContactInquirySection.jsx';
import OrbitalCtaSection from './components/OrbitalCtaSection.jsx';
import Footer from './components/Footer.jsx';
import LoginPage from './components/LoginPage.jsx';
import DepositModal from './components/DepositModal.jsx';
import WithdrawModal from './components/WithdrawModal.jsx';
import ComparePlansModal from './components/ComparePlansModal.jsx';
import AdminQueueModal from './components/AdminQueueModal.jsx';
import InfoModal from './components/InfoModal.jsx';
import SupportWidget from './components/SupportWidget.jsx';
import ToastBanner from './components/ToastBanner.jsx';

function AppShell() {
  const { authModal, hasStartedOrDeposited } = useFunding();

  return (
    <div className="min-h-screen bg-[#07090E] text-white selection:bg-[#00E599]/30 selection:text-[#00E599]">
      <Navbar />

      <main>
        <HeroSection />
        <TrustMarquee />
        <HowItWorksSection />
        <BotRunnerSection />
        <LiveSpreadsBoard />
        <PlansSection />
        <AiAdvantageSection />
        <LiveMetricsSection />
        <FaqSection />
        <ContactInquirySection />
        {!hasStartedOrDeposited && <OrbitalCtaSection />}
      </main>

      <Footer />

      <SupportWidget />
      <ToastBanner />

      {/* Global Interactive Modals */}
      <DepositModal />
      <WithdrawModal />
      <ComparePlansModal />
      <AdminQueueModal />
      <InfoModal />

      {/* Full-Screen LineSpiral WebGL2 Login / Sign Up View */}
      <AnimatePresence>{authModal && <LoginPage />}</AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <FundingProvider>
      <AppShell />
      <Analytics />
    </FundingProvider>
  );
}
