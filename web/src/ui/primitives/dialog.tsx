import { ReactNode, useEffect, useRef, useId } from 'react';
import { Icon } from '@/ui/atoms';

/**
 * Standard form-label styling for dialog fields — matches the uppercase
 * metadata labels used on the task-detail property grid so forms and
 * read-only property rows read as the same family.
 */
export function DialogFieldLabel({
  children,
  htmlFor,
}: {
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400"
    >
      {children}
    </label>
  );
}

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  children: ReactNode;
  size?: 'md' | 'lg' | 'xl' | '2xl';
  /** Rendered in the header before the close button (e.g. task type badge). */
  headerRight?: ReactNode;
  /** Sticky footer region below the scrolling body (e.g. Cancel/Submit buttons). */
  footer?: ReactNode;
}

const sizes = {
  md: 'max-w-[95vw] sm:max-w-md',
  lg: 'max-w-[95vw] sm:max-w-2xl',
  xl: 'max-w-[95vw] sm:max-w-4xl',
  '2xl': 'max-w-[97vw] sm:max-w-6xl xl:max-w-7xl',
};

export function Dialog({ open, onOpenChange, title, children, size = 'md', headerRight, footer }: DialogProps) {
  const titleId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<Element | null>(null);

  // Save + restore focus
  useEffect(() => {
    if (open) {
      previousFocus.current = document.activeElement;
      requestAnimationFrame(() => {
        const first = contentRef.current?.querySelector<HTMLElement>(
          'input:not([type=hidden]), button, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        first?.focus();
      });
    } else if (previousFocus.current instanceof HTMLElement) {
      previousFocus.current.focus();
      previousFocus.current = null;
    }
  }, [open]);

  // Focus trap + Escape
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onOpenChange(false);
        return;
      }
      if (e.key === 'Tab' && contentRef.current) {
        const els = contentRef.current.querySelectorAll<HTMLElement>(
          'input:not([type=hidden]), button, select, textarea, a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (els.length === 0) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', onKeyDown);
    // Prevent body scroll while dialog open
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-modal flex items-end justify-center bg-black/50 backdrop-blur-sm md:items-center md:p-4"
      onClick={() => onOpenChange(false)}
      role="presentation"
    >
      <div
        ref={contentRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${sizes[size]} flex flex-col rounded-t-xl bg-white shadow-xl max-h-[92vh] md:max-h-[90vh] md:rounded-lg dark:bg-slate-800`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3 dark:border-slate-700 shrink-0">
          <div id={titleId} className="flex min-w-0 flex-1 items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerRight}
            <button
              className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-brand"
              onClick={() => onOpenChange(false)}
              aria-label="Close dialog"
            >
              <Icon name="X" size={18} />
            </button>
          </div>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto">{children}</div>
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 dark:border-slate-700 dark:bg-slate-900/40">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
