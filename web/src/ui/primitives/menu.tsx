import clsx from 'clsx';
import {
  ButtonHTMLAttributes,
  HTMLAttributes,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Icon, type IconProps } from '../atoms/icon';
import { tokens } from '../tokens';

interface MenuProps {
  /** The trigger element (rendered as-is; should be a button-like child). */
  trigger: ReactNode;
  /** Menu placement relative to the trigger. */
  align?: 'start' | 'end';
  children: ReactNode;
  className?: string;
}

/**
 * Lightweight popover menu. Click trigger to open, click-away or Escape to close.
 * Children are typically `<MenuItem>` rows.
 */
export function Menu({ trigger, align = 'start', children, className }: MenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <span onClick={() => setOpen((v) => !v)}>{trigger}</span>
      {open && (
        <div
          role="menu"
          className={clsx(
            'absolute z-30 mt-1 min-w-[10rem] overflow-hidden rounded-md border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800',
            align === 'end' ? 'right-0' : 'left-0',
            className,
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: IconProps['name'];
  danger?: boolean;
}

export function MenuItem({ icon, danger, className, children, type = 'button', ...rest }: MenuItemProps) {
  return (
    <button
      role="menuitem"
      type={type}
      className={clsx(
        'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm transition',
        danger
          ? 'text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10'
          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700',
        tokens.focusRing,
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size="sm" />}
      <span className="truncate">{children}</span>
    </button>
  );
}

export function MenuSeparator(props: HTMLAttributes<HTMLDivElement>) {
  return <div role="separator" {...props} className={clsx('my-1 h-px bg-slate-200 dark:bg-slate-700', props.className)} />;
}
