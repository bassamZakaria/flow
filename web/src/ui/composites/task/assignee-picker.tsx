import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/ui/atoms';
import type { User } from '@/core/types/domain';
import { Avatar, Badge } from '@/ui/primitives';
import { displayUserName, displayUserInitials } from '@/core/utils/display';

interface Props {
  users: User[];
  assignees: User[];
  onChange: (assigneeUuids: string[]) => void;
  /** Optional "me" user to feature at the top of the list. */
  me?: User | null;
}

const POPOVER_WIDTH = 288;
const POPOVER_GAP = 4;
const VIEWPORT_MARGIN = 8;

/**
 * ClickUp-style assignee picker: avatar stack + dashed add button that opens a
 * searchable popover. Clicking an assigned user's avatar removes them; the
 * popover toggles assignment with a checkmark on selected rows.
 *
 * The popover is rendered into a portal at fixed coordinates derived from the
 * trigger so it never overflows ancestor scroll containers (which previously
 * shifted the side panel left when the search input auto-focused).
 */
export function AssigneePicker({ users, assignees, onChange, me }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const assignedUuids = useMemo(() => new Set(assignees.map((a) => a.uuid)), [assignees]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    function place() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const top = rect.bottom + POPOVER_GAP;
      // Right-align the popover with the trigger so it grows leftward — the
      // picker sits on the right side of its row, so left-align would overflow
      // the side panel and trigger an auto-scroll on focus.
      const rawLeft = rect.right - POPOVER_WIDTH;
      const maxLeft = window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN;
      const left = Math.max(VIEWPORT_MARGIN, Math.min(rawLeft, maxLeft));
      setPos({ top, left });
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    } else {
      setQuery('');
    }
  }, [open]);

  function toggle(uuid: string) {
    if (assignedUuids.has(uuid)) {
      onChange(assignees.filter((a) => a.uuid !== uuid).map((a) => a.uuid));
    } else {
      onChange([...assignees.map((a) => a.uuid), uuid]);
    }
  }

  function remove(uuid: string) {
    onChange(assignees.filter((a) => a.uuid !== uuid).map((a) => a.uuid));
  }

  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    const base = users.filter((u) => {
      if (!q) return true;
      const full = `${u.firstName} ${u.lastName}`.toLowerCase();
      return full.includes(q) || u.email.toLowerCase().includes(q);
    });
    // Surface "me" at the top when present and matching.
    if (!me) return base;
    const rest = base.filter((u) => u.uuid !== me.uuid);
    const meMatch = base.find((u) => u.uuid === me.uuid);
    return meMatch ? [meMatch, ...rest] : base;
  }, [users, q, me]);

  return (
    <div className="flex items-center gap-1">
      <div className="flex items-center -space-x-1.5">
        {assignees.map((u) => (
          <button
            key={u.uuid}
            type="button"
            onClick={() => remove(u.uuid)}
            aria-label={`Remove ${u.firstName} ${u.lastName}`}
            title={`${u.firstName} ${u.lastName} — click to remove`}
            className="group grid rounded-full ring-2 ring-white transition-transform hover:z-10 hover:-translate-y-0.5 dark:ring-slate-800"
          >
            <span className="col-start-1 row-start-1">
              <Avatar
                name={`${u.firstName} ${u.lastName}`}
                src={u.avatarUrl}
                size="sm"
                invited={!!u.invitedAt}
                initials={displayUserInitials(u)}
              />
            </span>
            <span className="col-start-1 row-start-1 hidden h-3 w-3 -translate-y-0.5 translate-x-0.5 items-center justify-center justify-self-end self-start rounded-full bg-red-500 text-white group-hover:flex">
              <Icon name="X" size={8} strokeWidth={3} />
            </span>
          </button>
        ))}
      </div>
      <button
        ref={triggerRef}
        type="button"
        data-cy="assignee-add-button"
        aria-label="Add assignee"
        title="Assign"
        onClick={() => setOpen((v) => !v)}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 transition-colors hover:border-brand-500 hover:bg-brand-50 hover:text-brand-500 dark:border-slate-600 dark:hover:border-brand-400 dark:hover:bg-brand-900/20 dark:hover:text-brand-400"
      >
        <Icon name="Plus" size={12} strokeWidth={2.5} />
      </button>

      {open && pos && createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Assign people"
          data-cy="assignee-popover"
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: POPOVER_WIDTH }}
          className="z-modal overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 px-2.5 py-2 dark:border-slate-700">
            <Icon name="Search" size={14} className="text-slate-400" />
            <input
              ref={inputRef}
              data-cy="assignee-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people..."
              className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
            />
          </div>
          <ul role="listbox" className="max-h-72 overflow-y-auto py-1">
            {matches.length === 0 && (
              <li className="px-3 py-4 text-center text-xs text-slate-400">No people found</li>
            )}
            {matches.map((u) => {
              const selected = assignedUuids.has(u.uuid);
              const isMe = me?.uuid === u.uuid;
              return (
                <li key={u.uuid}>
                  <button
                    type="button"
                    data-cy={`assignee-option-${u.uuid}`}
                    aria-selected={selected}
                    onClick={() => toggle(u.uuid)}
                    className="flex w-full items-center gap-2.5 px-2.5 py-1.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-700/60"
                  >
                    <Avatar
                      name={`${u.firstName} ${u.lastName}`}
                      src={u.avatarUrl}
                      size="sm"
                      invited={!!u.invitedAt}
                      initials={displayUserInitials(u)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-slate-900 dark:text-white">
                          {displayUserName(u)}
                        </span>
                        {isMe && (
                          <span className="shrink-0 rounded bg-slate-100 px-1 py-px text-2xs font-medium uppercase text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                            Me
                          </span>
                        )}
                        {u.invitedAt && (
                          <Badge tone="bg-slate-100 text-slate-500 dark:bg-slate-700/60 dark:text-slate-400" className="shrink-0">
                            Invited
                          </Badge>
                        )}
                      </div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {u.email}
                      </div>
                    </div>
                    {selected && (
                      <Icon name="Check" size={14} className="shrink-0 text-brand-500" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  );
}
