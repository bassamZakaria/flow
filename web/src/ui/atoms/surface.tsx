import clsx from 'clsx';
import { HTMLAttributes } from 'react';
import { tokens, type SurfaceName } from '../tokens';

interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  variant?: SurfaceName;
  bordered?: boolean;
  rounded?: keyof typeof tokens.radius;
  padded?: 'none' | 'sm' | 'md' | 'lg';
}

const padClass = {
  none: '',
  sm: 'p-2',
  md: 'p-4',
  lg: 'p-6',
} as const;

/** Bare surface block — wraps the chosen surface tokens. The base unit for cards,
 *  panels, popovers, etc. */
export function Surface({
  variant = 'base',
  bordered,
  rounded = 'lg',
  padded = 'none',
  className,
  ...rest
}: SurfaceProps) {
  return (
    <div
      className={clsx(
        tokens.surface[variant],
        tokens.radius[rounded],
        padClass[padded],
        bordered && 'border border-slate-200 dark:border-slate-700',
        className,
      )}
      {...rest}
    />
  );
}
