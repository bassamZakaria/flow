import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  // Badge dots are derived at runtime from tone tokens (see Badge.extractDotColor),
  // so the JIT scanner never sees the class literal. Safelist the -500 bg shades
  // for every colour we actually use on tone tokens.
  safelist: [
    'bg-slate-400',
    'bg-slate-500',
    'bg-red-500',
    'bg-orange-500',
    'bg-amber-500',
    'bg-yellow-500',
    'bg-green-500',
    'bg-blue-500',
    'bg-purple-500',
    'bg-pink-500',
    'bg-indigo-500',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#6366F1',
          50: '#EEF2FF',
          100: '#E0E7FF',
          200: '#C7D2FE',
          300: '#A5B4FC',
          400: '#818CF8',
          500: '#6366F1',
          600: '#4F46E5',
          700: '#4338CA',
          800: '#3730A3',
          900: '#312E81',
        },
        surface: {
          DEFAULT: '#ffffff',
          dark: '#0F172A',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      // Sub-`text-xs` micro-tiers used across compact UI (kbd hints, kicker labels,
      // squad-tree node tags, kanban column titles, etc.). Centralised so a redesign
      // can re-tune the smallest end of the scale in one place.
      fontSize: {
        '4xs': ['0.5rem', { lineHeight: '0.75rem' }],     // 8px
        '3xs': ['0.5625rem', { lineHeight: '0.8125rem' }],// 9px
        '2xs': ['0.625rem', { lineHeight: '0.875rem' }],  // 10px
        tiny: ['0.6875rem', { lineHeight: '1rem' }],      // 11px
        stat: ['0.8125rem', { lineHeight: '1.125rem' }],  // 13px
        callout: ['0.9375rem', { lineHeight: '1.375rem' }], // 15px
      },
      // Layering scale — every overlay, dropdown, dialog, toast, etc. should pick a
      // semantic name from here instead of hand-picking a number. Higher number wins.
      zIndex: {
        dropdown: '40',     // page-level dropdowns, popovers, side drawers, tooltips
        modal: '50',        // dialogs, side sheets, modal overlays, mobile menu
        modalAbove: '60',   // overlays that must layer above modals (install prompt)
        toast: '100',       // toasts, command palette
        contextMenu: '200', // context menus, focus skip-link (must beat toast)
      },
    },
  },
  plugins: [],
} satisfies Config;
