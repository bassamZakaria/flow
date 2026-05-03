import { ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Icon } from '@/ui/atoms';

interface SideSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  children: ReactNode;
  /**
   * Width on xl+ screens. Defaults to 640px (Linear-style fixed width).
   * Below xl, the sheet expands to a percentage and on small screens covers full width.
   */
  width?: number;
  /** Rendered before the close button in the header. */
  headerRight?: ReactNode;
  /** Sticky footer below the scrolling body. */
  footer?: ReactNode;
  /**
   * Called when the user uses the built-in prev/next nav (j/k or [/] or arrows).
   * If not provided, the keys do nothing.
   */
  onNavigate?: (direction: 'prev' | 'next') => void;
}

export function SideSheet({
  open,
  onOpenChange,
  title,
  children,
  width = 640,
  headerRight,
  footer,
  onNavigate,
}: SideSheetProps) {
  const titleId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<Element | null>(null);
  const [mounted, setMounted] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 1280 : window.innerWidth,
  );

  useEffect(() => {
    function onResize() {
      setViewportWidth(window.innerWidth);
    }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (open) {
      setMounted(true);
      previousFocus.current = document.activeElement;
    } else if (previousFocus.current instanceof HTMLElement) {
      previousFocus.current.focus();
      previousFocus.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onOpenChange(false);
        return;
      }

      const target = e.target as HTMLElement | null;
      const inField =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inField) return;

      if (!onNavigate) return;
      if (e.key === 'j' || e.key === 'ArrowDown' || e.key === ']') {
        e.preventDefault();
        onNavigate('next');
      } else if (e.key === 'k' || e.key === 'ArrowUp' || e.key === '[') {
        e.preventDefault();
        onNavigate('prev');
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange, onNavigate]);

  if (!open && !mounted) return null;

  // Responsive width:
  // - <640px (mobile): full width, edge-to-edge
  // - 640–1023px (tablet): 92vw, leaves a slim backdrop
  // - 1024–1279px (laptop): 85vw
  // - >=1280px (desktop): min(configured width, 100vw - 96px) so a backdrop strip is always visible
  let sheetWidth: string;
  if (viewportWidth < 640) {
    sheetWidth = '100%';
  } else if (viewportWidth < 1024) {
    sheetWidth = '92vw';
  } else if (viewportWidth < 1280) {
    sheetWidth = '85vw';
  } else {
    sheetWidth = `min(${width}px, calc(100vw - 96px))`;
  }

  return (
    <div
      className={`fixed inset-0 z-modal ${open ? '' : 'pointer-events-none'}`}
      role="presentation"
      aria-hidden={!open}
    >
      <div
        className={`absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 xl:bg-black/30 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={() => onOpenChange(false)}
      />
      <div
        ref={contentRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onTransitionEnd={() => {
          if (!open) setMounted(false);
        }}
        className={`absolute right-0 top-0 flex h-full max-w-[100vw] flex-col bg-white shadow-2xl transition-transform duration-200 ease-out dark:bg-slate-900 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{ width: sheetWidth, maxWidth: '100vw' }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
          <div
            id={titleId}
            className="flex min-w-0 flex-1 items-center gap-2"
          >
            {title}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerRight}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close panel (Esc)"
              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Icon name="X" size={16} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/40">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
