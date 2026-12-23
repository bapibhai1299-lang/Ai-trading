import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';

const TONE_MAP = {
  emerald: {
    border: 'border-[#00E599]/40',
    icon: CheckCircle2,
    iconColor: 'text-[#00E599]'
  },
  cyan: {
    border: 'border-[#00B8FF]/40',
    icon: Info,
    iconColor: 'text-[#00B8FF]'
  },
  amber: {
    border: 'border-amber-400/40',
    icon: AlertTriangle,
    iconColor: 'text-amber-300'
  },
  rose: {
    border: 'border-rose-500/40',
    icon: AlertTriangle,
    iconColor: 'text-rose-400'
  }
};

export default function ToastBanner() {
  const { toast, setToast } = useFunding();
  const cfg = toast ? TONE_MAP[toast.tone] || TONE_MAP.emerald : null;
  const Icon = cfg?.icon;

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-md pointer-events-none">
      <AnimatePresence>
        {toast && cfg && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#0D1422]/95 border ${cfg.border} backdrop-blur-xl shadow-[0_18px_50px_rgba(0,0,0,0.65)]`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${cfg.iconColor}`} />
            <p className="text-xs sm:text-[13px] font-medium text-white flex-1">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-coolGray hover:text-white p-0.5"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
