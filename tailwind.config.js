/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#07090E',
        'obsidian-light': '#0B0F19',
        slateGlass: '#0F1420',
        emeraldAccent: '#00E599',
        cyberBlue: '#00B8FF',
        coolGray: '#94A3B8'
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      boxShadow: {
        'emerald-glow': '0 0 32px rgba(0, 229, 153, 0.35), 0 0 8px rgba(0, 229, 153, 0.2)',
        'emerald-glow-lg': '0 0 55px rgba(0, 229, 153, 0.42), 0 0 18px rgba(0, 184, 255, 0.18)',
        'cyan-glow': '0 0 36px rgba(0, 184, 255, 0.28)',
        'glass-card': '0 24px 60px -16px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.06)'
      },
      animation: {
        'marquee-slow': 'marquee 38s linear infinite',
        'marquee-reverse': 'marqueeReverse 44s linear infinite',
        'orbit-slow': 'spin 28s linear infinite',
        'orbit-reverse': 'spinReverse 28s linear infinite',
        'pulse-soft': 'pulseSoft 3.2s ease-in-out infinite',
        'shimmer': 'shimmer 2.8s linear infinite'
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' }
        },
        marqueeReverse: {
          '0%': { transform: 'translateX(-50%)' },
          '100%': { transform: 'translateX(0%)' }
        },
        spinReverse: {
          '0%': { transform: 'rotate(360deg)' },
          '100%': { transform: 'rotate(0deg)' }
        },
        pulseSoft: {
          '0%, 100%': { opacity: '0.75', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.04)' }
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' }
        }
      }
    }
  },
  plugins: []
};
