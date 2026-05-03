import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/ui/atoms';
import type { SavedView } from '@/core/types/view';

interface Props {
  view: SavedView;
  onRename: () => void;
  onDuplicate: () => void;
  onTogglePin: () => void;
  onSetDefault: () => void;
  onToggleVisibility: () => void;
  onDelete: () => void;
}

export function ViewActionsMenu({
  view, onRename, onDuplicate, onTogglePin, onSetDefault, onToggleVisibility, onDelete,
}: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        aria-label={`View actions for ${view.name}`}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-600/40 dark:hover:text-slate-200"
      >
        <Icon name="MoreHorizontal" size="xs" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-modal mt-1 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <MenuItem icon={<Icon name="Pencil" size="xs" />} label="Rename" onClick={() => { setOpen(false); onRename(); }} />
          <MenuItem icon={<Icon name="Copy" size="xs" />} label="Duplicate" onClick={() => { setOpen(false); onDuplicate(); }} />
          <MenuItem
            icon={view.isPinned ? <Icon name="PinOff" size="xs" /> : <Icon name="Pin" size="xs" />}
            label={view.isPinned ? 'Unpin from tabs' : 'Pin to tabs'}
            onClick={() => { setOpen(false); onTogglePin(); }}
          />
          <MenuItem
            icon={<Icon name="Star" size="xs" />}
            label={view.isDefault ? 'Default view' : 'Set as default'}
            onClick={() => { setOpen(false); onSetDefault(); }}
            disabled={view.isDefault}
          />
          <MenuItem
            icon={view.visibility === 'private' ? <Icon name="Eye" size="xs" /> : <Icon name="Lock" size="xs" />}
            label={view.visibility === 'private' ? 'Make shared' : 'Make private'}
            onClick={() => { setOpen(false); onToggleVisibility(); }}
          />
          <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
          <MenuItem
            icon={<Icon name="Trash2" size="xs" />}
            label="Delete"
            danger
            onClick={() => { setOpen(false); onDelete(); }}
          />
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon, label, onClick, danger, disabled,
}: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        disabled
          ? 'flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-400 dark:text-slate-600'
          : danger
          ? 'flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30'
          : 'flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/60'
      }
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}
