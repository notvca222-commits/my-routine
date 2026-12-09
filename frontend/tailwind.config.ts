import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-thai)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 28px -6px rgba(99, 102, 241, 0.45)',
        'glow-emerald': '0 0 24px -6px rgba(16, 185, 129, 0.45)',
      },
      keyframes: {
        'pop-check': {
          '0%': { transform: 'scale(0.85)' },
          '50%': { transform: 'scale(1.12)' },
          '100%': { transform: 'scale(1)' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'pop-check': 'pop-check 0.25s ease-out',
        'fade-up': 'fade-up 0.28s ease-out',
      },
    },
  },
  plugins: [],
};

export default config;
