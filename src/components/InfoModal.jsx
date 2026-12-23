import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle2, ShieldCheck } from 'lucide-react';
import { INFO_DOCS } from '../data/fundingData.js';
import { useFunding } from '../context/FundingContext.jsx';

export default function InfoModal() {
  const { infoModal, closeInfoModal } = useFunding();
  const doc = infoModal.key ? INFO_DOCS[infoModal.key] : null;

  useEffect(() => {
    if (infoModal.open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [infoModal.open]);

  return (
    <AnimatePresence>
      {infoModal.open && doc && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeInfoModal();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="relative w-full max-w-xl rounded-[26px] bg-[#0B101B] border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#00E599] to-[#00B8FF]" />

            <button
              type="button"
              onClick={closeInfoModal}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-coolGray hover:text-white flex items-center justify-center"
              aria-label="Close document"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 sm:p-8 space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#00B8FF]/15 border border-[#00B8FF]/30 text-[#00B8FF] font-mono text-[10.5px] font-semibold uppercase">
                  <ShieldCheck className="w-3 h-3" />
                  {doc.badge}
                </span>
                <h3 className="mt-3 font-display text-2xl font-bold text-white">
                  {doc.title}
                </h3>
              </div>

              <div className="space-y-3 text-sm leading-relaxed text-coolGray">
                {doc.body.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>

              {doc.bullets?.length > 0 && (
                <div className="rounded-2xl bg-[#070B13] border border-white/[0.08] p-4 space-y-2.5">
                  {doc.bullets.map((b) => (
                    <div key={b} className="flex items-start gap-2.5 text-xs text-white/90">
                      <CheckCircle2 className="w-4 h-4 text-[#00E599] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={closeInfoModal}
                className="w-full py-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
