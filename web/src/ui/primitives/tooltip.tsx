import clsx from 'clsx';
import { ReactElement, ReactNode, cloneElement, useId, useState } from 'react';

interface TooltipProps {
  label: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  children: ReactElement<{
    onMouseEnter?: (e: React.MouseEvent) => void;
    onMouseLeave?: (e: React.MouseEvent) => void;
    onFocus?: (e: React.FocusEvent) => void;
    onBlur?: (e: React.FocusEvent) => void;
    'aria-describedby'?: string;
  }>;
}

/**
 * CSS-positioned tooltip. Renders only on hover/focus to keep DOM light.
 * For complex placements, swap this implementation with floating-ui.
 */
export function Tooltip({ label, side = 'top', children }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);

  const positions: Record<typeof side, string> = {
    top: 'bottom-full left-1/2 mb-1.5 -translate-x-1/2',
    right: 'left-full top-1/2 ml-1.5 -translate-y-1/2',
    bottom: 'top-full left-1/2 mt-1.5 -translate-x-1/2',
    left: 'right-full top-1/2 mr-1.5 -translate-y-1/2',
  };

  return (
    <span className="relative inline-flex">
      {cloneElement(children, {
        onMouseEnter: (e: React.MouseEvent) => {
          children.props.onMouseEnter?.(e);
          setOpen(true);
        },
        onMouseLeave: (e: React.MouseEvent) => {
          children.props.onMouseLeave?.(e);
          setOpen(false);
        },
        onFocus: (e: React.FocusEvent) => {
          children.props.onFocus?.(e);
          setOpen(true);
        },
        onBlur: (e: React.FocusEvent) => {
          children.props.onBlur?.(e);
          setOpen(false);
        },
        'aria-describedby': id,
      })}
      {open && (
        <span
          role="tooltip"
          id={id}
          className={clsx(
            'pointer-events-none absolute z-dropdown whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-tiny font-medium text-white shadow-md dark:bg-slate-100 dark:text-slate-900',
            positions[side],
          )}
        >
          {label}
        </span>
      )}
    </span>
  );
}
