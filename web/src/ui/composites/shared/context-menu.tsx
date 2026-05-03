import { useEffect, useRef } from 'react';
import clsx from 'clsx';

export interface ContextMenuItem {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  divider?: boolean;
  disabled?: boolean;
  title?: string;
}

export interface ContextMenuProps {
  items: ContextMenuItem[];
  position: { x: number; y: number } | null;
  onClose: () => void;
}

export function ContextMenu({ items, position, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!position) return;

    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    }

    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [position, onClose]);

  // Adjust position to stay within viewport
  useEffect(() => {
    if (!position || !menuRef.current) return;
    const menu = menuRef.current;
    const rect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (rect.right > vw) {
      menu.style.left = `${position.x - rect.width}px`;
    }
    if (rect.bottom > vh) {
      menu.style.top = `${position.y - rect.height}px`;
    }
  }, [position]);

  if (!position) return null;

  return (
    <div
      ref={menuRef}
      className="fixed z-contextMenu min-w-[180px] rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800"
      style={{ left: position.x, top: position.y }}
    >
      {items.map((item, idx) => (
        <div key={idx}>
          {item.divider && idx > 0 && (
            <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
          )}
          <button
            disabled={item.disabled}
            title={item.title}
            className={clsx(
              'flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors',
              item.disabled
                ? 'cursor-not-allowed text-slate-400 dark:text-slate-500'
                : item.danger
                ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700',
            )}
            onClick={() => {
              if (item.disabled) return;
              item.onClick();
              onClose();
            }}
          >
            {item.icon && <span className="flex shrink-0">{item.icon}</span>}
            {item.label}
          </button>
        </div>
      ))}
    </div>
  );
}
