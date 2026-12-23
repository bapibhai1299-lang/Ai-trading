import { useId } from 'react';

export default function BrandLogo({ size = 34, showWordmark = true, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `fai-grad-${uid}`;
  const glowId = `fai-glow-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_0_12px_rgba(0,229,153,0.35)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="36" x2="36" y2="4" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00E599" />
            <stop offset="55%" stopColor="#1DE9C4" />
            <stop offset="100%" stopColor="#00B8FF" />
          </linearGradient>
          <radialGradient id={glowId} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#00E599" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#07090E" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Hexagon outer frame */}
        <path
          d="M20 2.5L35.2 11.25V28.75L20 37.5L4.8 28.75V11.25L20 2.5Z"
          fill="#0B101B"
          stroke={`url(#${gradId})`}
          strokeWidth="1.6"
        />
        <path
          d="M20 2.5L35.2 11.25V28.75L20 37.5L4.8 28.75V11.25L20 2.5Z"
          fill={`url(#${glowId})`}
        />

        {/* Subtle geometric candlestick wick */}
        <line
          x1="14.2"
          y1="10.2"
          x2="14.2"
          y2="30.2"
          stroke="#00E599"
          strokeOpacity="0.45"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Abstract "F" fusing upward trend vector & AI circuit arm */}
        <path
          d="M14.2 27.6V13.8H26.4"
          stroke={`url(#${gradId})`}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.2 20.4H22.2L25.4 17.2"
          stroke={`url(#${gradId})`}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Upward trend spark arrow tip */}
        <path
          d="M23.8 13.8H26.8V16.8"
          stroke="#00B8FF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* AI Neural Node sparks */}
        <circle cx="27.2" cy="13.2" r="2.2" fill="#00B8FF" />
        <circle cx="25.6" cy="24.2" r="1.9" fill="#00E599" />
        <line
          x1="19.5"
          y1="20.4"
          x2="24.5"
          y2="23.6"
          stroke="#00E599"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>

      {showWordmark && (
        <span className="inline-flex items-baseline gap-1 font-display tracking-tight leading-none">
          <span className="text-[1.22rem] font-bold text-white">Funding</span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md border border-[#00E599]/35 bg-[#00E599]/10 shadow-[0_0_16px_rgba(0,229,153,0.22)]">
            <span className="text-[0.76rem] font-mono font-bold tracking-wider uppercase leading-none text-gradient-brand">
              ai
            </span>
          </span>
        </span>
      )}
    </span>
  );
}
