import clsx from 'clsx';
import { ReactNode } from 'react';
import { tokens, type ToneName } from '../tokens';
import { Icon, type IconProps } from '../atoms/icon';

interface CalloutProps {
  tone?: ToneName;
  icon?: IconProps['name'];
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/**
 * Inline alert / notice box. Use for empty-but-positive states ("everything is
 * clean"), warnings, and informational tips. For full-page empty states with a
 * call-to-action, use `EmptyState` instead.
 */
export function Callout({ tone = 'info', icon, title, children, className }: CalloutProps) {
  return (
    <div
      role="status"
      className={clsx(
        'flex items-start gap-2 rounded-md px-3 py-2 text-sm ring-1 ring-inset',
        tokens.tone[tone],
        className,
      )}
    >
      {icon && <Icon name={icon} size="sm" className="mt-0.5" />}
      <div className="min-w-0 flex-1">
        {title && <div className="font-medium">{title}</div>}
        {children && <div className={clsx(title && 'mt-0.5')}>{children}</div>}
      </div>
    </div>
  );
}
