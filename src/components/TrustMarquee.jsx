import { EXCHANGES } from '../data/fundingData.js';

export default function TrustMarquee() {
  const doubled = [...EXCHANGES, ...EXCHANGES, ...EXCHANGES];

  return (
    <div className="relative border-y border-white/[0.06] bg-[#090C14]/80 py-5 overflow-hidden marquee-track">
      <div className="marquee-mask flex overflow-hidden">
        <div className="flex shrink-0 items-center gap-12 pr-12 animate-marquee-slow">
          {doubled.map((ex, idx) => (
            <div
              key={`${ex.id}-${idx}`}
              className="inline-flex items-center gap-2.5 shrink-0 opacity-75 hover:opacity-100 transition-opacity cursor-default"
            >
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center font-mono text-[10px] font-bold border border-white/10"
                style={{
                  backgroundColor: `${ex.color}1F`,
                  color: ex.color
                }}
              >
                {ex.symbol}
              </span>
              <span className="text-sm font-semibold text-white/90 whitespace-nowrap">
                {ex.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
