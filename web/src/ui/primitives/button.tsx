import clsx from 'clsx';
import { ButtonHTMLAttributes, forwardRef } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const base =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md font-medium transition-[background,border-color,color,box-shadow,transform] duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed dark:focus-visible:ring-offset-slate-900 active:scale-[0.98]';

const variants: Record<Variant, string> = {
  primary:
    'bg-brand-500 text-white shadow-sm shadow-brand-500/30 hover:bg-brand-600 hover:shadow-brand-500/40 focus-visible:ring-brand-400 dark:bg-brand-500 dark:hover:bg-brand-400',
  secondary:
    'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:ring-slate-300 hover:text-slate-900 focus-visible:ring-brand-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700/60 dark:hover:ring-slate-600 dark:hover:text-white',
  ghost:
    'text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-slate-300 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
  danger:
    'bg-red-600 text-white shadow-sm shadow-red-500/30 hover:bg-red-700 focus-visible:ring-red-400',
};

// Mobile-safe touch targets: sm bumps from h-7 → h-8 on mobile (32px), stays
// h-7 from sm: upwards for density. md always comfortable. lg reserved for
// touch-first CTAs.
const sizes: Record<Size, string> = {
  sm: 'h-8 px-2.5 text-xs sm:h-7',
  md: 'min-h-[44px] px-3.5 text-sm md:min-h-0 md:h-9',
  lg: 'h-11 px-5 text-sm',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', className, ...props }, ref) => (
    <button ref={ref} className={clsx(base, variants[variant], sizes[size], className)} {...props} />
  ),
);
Button.displayName = 'Button';
