import { ComponentType, SVGProps } from 'react';
import * as Lucide from 'lucide-react';
import clsx from 'clsx';

/**
 * Icon atom — single chokepoint for the icon set. All composites and pages
 * should use `<Icon name="x" />` instead of importing from `lucide-react`
 * directly so the icon library can be swapped in one place.
 */

export type IconName = keyof typeof iconMap;

const iconMap = Lucide as unknown as Record<string, ComponentType<SVGProps<SVGSVGElement> & { size?: number | string }>>;

const sizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
} as const;

export type IconSize = keyof typeof sizes | number;

export interface IconProps {
  /** Lucide icon name. Literal names get autocomplete; pass `string` for
   *  dynamic lookups (e.g. `STATUS_ICONS[status]`). Unknown names render
   *  null + console.warn in dev. */
  name: IconName | (string & {});
  size?: IconSize;
  className?: string;
  strokeWidth?: number | string;
  /** When true, hides the icon from assistive tech (use when adjacent text already conveys meaning). */
  decorative?: boolean;
  'aria-label'?: string;
}

export function Icon({ name, size = 'md', className, strokeWidth, decorative = true, 'aria-label': ariaLabel }: IconProps) {
  const Comp = iconMap[name as string];
  if (!Comp) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(`<Icon name="${String(name)}"> — no matching lucide icon`);
    }
    return null;
  }
  const px = typeof size === 'number' ? size : sizes[size];
  const a11y = decorative
    ? { 'aria-hidden': true as const, focusable: false as const }
    : { 'aria-label': ariaLabel ?? String(name), role: 'img' as const };
  return <Comp size={px} strokeWidth={strokeWidth} className={clsx('shrink-0', className)} {...a11y} />;
}
