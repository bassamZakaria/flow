import clsx from 'clsx';
import { InputHTMLAttributes, TextareaHTMLAttributes, forwardRef } from 'react';

// Shared form-control chrome. Soft slate-50 resting bg so inputs read as
// affordances without relying on a visible 1px border; ring-inset focus
// picks up the brand palette and matches the button language.
const CONTROL_BASE =
  'w-full rounded-md border border-transparent bg-slate-50 px-3 text-sm text-slate-900 shadow-[inset_0_0_0_1px_rgb(226_232_240)] placeholder:text-slate-400 transition-[box-shadow,background] focus:outline-none focus-visible:bg-white focus-visible:shadow-[inset_0_0_0_2px_theme(colors.brand.400)] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-800/60 dark:text-slate-100 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)] dark:placeholder:text-slate-500 dark:focus-visible:bg-slate-800 dark:focus-visible:shadow-[inset_0_0_0_2px_theme(colors.brand.400)]';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={clsx(CONTROL_BASE, 'h-9', className)}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={clsx(CONTROL_BASE, 'min-h-[96px] py-2', className)}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={clsx(CONTROL_BASE, 'h-9 pr-8', className)}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = 'Select';
