import clsx from 'clsx';
import { ButtonHTMLAttributes } from 'react';
import { tokens, type ToneName } from '../tokens';
import { Icon, type IconProps } from '../atoms/icon';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: ToneName;
  selected?: boolean;
  iconLeft?: IconProps['name'];
  iconRight?: IconProps['name'];
}

/**
 * Chip — interactive token (filter, choice, removable tag). Differs from
 * Badge in that it's clickable and supports a "selected" state.
 */
export function Chip({
  tone = 'neutral',
  selected,
  iconLeft,
  iconRight,
  className,
  children,
  type = 'button',
  ...rest
}: ChipProps) {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition',
        tokens.tone[tone],
        selected
          ? 'shadow-inner ring-2'
          : 'opacity-90 hover:opacity-100',
        tokens.focusRing,
        className,
      )}
      aria-pressed={selected}
      {...rest}
    >
      {iconLeft && <Icon name={iconLeft} size="xs" />}
      <span className="truncate">{children}</span>
      {iconRight && <Icon name={iconRight} size="xs" />}
    </button>
  );
}
