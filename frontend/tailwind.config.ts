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
      // Bespoke Japanese Minimalist Stationery Palette extracted directly from the My Routine logo
      // Primary: Deep Ink Navy (#1C2D4A) | Accent: Vermilion Red Dot (#E25544) | Canvas: Warm Paper (#F7F4EE)
      colors: {
        indigo: {
          50: '#f3f6fa',
          100: '#e5ecf4',
          200: '#cbd8e8',
          300: '#9fb8d8',
          400: '#7294c0',
          500: '#3b5c8e',
          600: '#243b61',
          700: '#1c2d4a',
          800: '#152239',
          900: '#0f1829',
          950: '#080e19',
        },
        violet: {
          50: '#f4f6fa',
          100: '#e6ecf4',
          200: '#ccd7e7',
          300: '#a3b8d6',
          400: '#7a98c2',
          500: '#45689c',
          600: '#2f4d7c',
          700: '#233b61',
          800: '#182a47',
          900: '#101c31',
          950: '#0a1220',
        },
        vermilion: {
          50: '#fdf3f1',
          100: '#fbe4e0',
          400: '#eb7163',
          500: '#e25544',
          600: '#cc4232',
        },
      },
      boxShadow: {
        glow: '0 4px 16px -4px rgba(28, 45, 74, 0.28)',
        'glow-emerald': '0 4px 14px -4px rgba(16, 185, 129, 0.25)',
      },
      keyframes: {
        'pop-check': {
          '0%': { transform: 'scale(0.88)' },
          '50%': { transform: 'scale(1.08)' },
          '100%': { transform: 'scale(1)' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'pop-check': 'pop-check 0.22s ease-out',
        'fade-up': 'fade-up 0.24s ease-out',
      },
    },
  },
  plugins: [],
};

export default config;
