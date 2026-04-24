import { forwardRef, type InputHTMLAttributes } from 'react';
import clsx from 'clsx';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

export const Checkbox = forwardRef<HTMLInputElement, Props>(function Checkbox(
  { className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type="checkbox"
      className={clsx(
        'h-4 w-4 shrink-0 rounded border-gray-300 text-blue-600 focus:ring-blue-500',
        'dark:border-gray-600 dark:bg-gray-800',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        className,
      )}
      {...props}
    />
  );
});
Checkbox.displayName = 'Checkbox';
