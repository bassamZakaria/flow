/**
 * Design tokens — single source of truth for spacing, radius, typography, and
 * semantic color roles. Components should reference these constants instead of
 * hardcoding magic Tailwind class strings, so swapping the design system later
 * only requires editing this file (and the matching Tailwind config).
 */

export const tokens = {
  /** Border radius scale (matches Tailwind's `rounded-*` utilities). */
  radius: {
    sm: 'rounded-sm',
    md: 'rounded-md',
    lg: 'rounded-lg',
    xl: 'rounded-xl',
    pill: 'rounded-full',
  },
  /** Spacing scale used by layout atoms and gap utilities. */
  space: {
    none: '0',
    xs: '0.25rem', // 4px
    sm: '0.5rem',  // 8px
    md: '0.75rem', // 12px
    lg: '1rem',    // 16px
    xl: '1.5rem',  // 24px
    '2xl': '2rem', // 32px
  },
  /** Typography scale (Tailwind class strings). */
  text: {
    label: 'text-xs',
    body: 'text-sm',
    title: 'text-lg font-semibold',
    headline: 'text-xl font-semibold',
  },
  /** Surface roles — semantic color groups for components to compose. */
  surface: {
    base: 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100',
    raised: 'bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100',
    sunken: 'bg-slate-50 text-slate-900 dark:bg-slate-900/60 dark:text-slate-100',
    inverse: 'bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900',
  },
  /** Tone presets — for badges, chips, callouts. Keep these centralized so a
   *  redesign can re-map all "danger" surfaces in one place. */
  tone: {
    neutral: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-700/60 dark:text-slate-300 dark:ring-slate-600',
    info: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30',
    success: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
    warning: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
    danger: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30',
    brand: 'bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/30',
  },
  /** Focus ring used by all interactive primitives. */
  focusRing: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900',
} as const;

/**
 * Curated swatches for user-pickable accent colors (spaces, squads, labels).
 * Hand-picked from Tailwind 500-tier so contrast holds in light & dark mode.
 * Lower-cased hex strings — keep them stable, downstream code may compare.
 */
export const paletteColors = [
  '#6366f1', // indigo
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#ef4444', // red
  '#f97316', // orange
  '#eab308', // yellow
  '#22c55e', // green
  '#14b8a6', // teal
  '#3b82f6', // blue
  '#06b6d4', // cyan
  '#10b981', // emerald
  '#64748b', // slate
] as const;

export const defaultPaletteColor = paletteColors[0];

export type ToneName = keyof typeof tokens.tone;
export type SurfaceName = keyof typeof tokens.surface;
