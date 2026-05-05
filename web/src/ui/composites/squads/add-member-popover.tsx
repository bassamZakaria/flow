import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Avatar, Input, Spinner } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { Squad, SquadMember, User } from '@/core/types/domain';

interface Props {
  open: boolean;
  squad: Squad | null;
  users: User[];
  members: SquadMember[];
  onClose: () => void;
  onAdd: (userUuid: string) => Promise<void>;
}

function compareUsers(a: User, b: User) {
  return `${a.firstName} ${a.lastName}`
    .toLowerCase()
    .localeCompare(`${b.firstName} ${b.lastName}`.toLowerCase());
}

export function AddMemberPopover({ open, squad, users, members, onClose, onAdd }: Props) {
  const [query, setQuery] = useState('');
  const [pendingUuid, setPendingUuid] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const memberUuids = useMemo(() => new Set(members.map((m) => m.user.uuid)), [members]);
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users
      .filter((u) => !memberUuids.has(u.uuid))
      .filter((u) => {
        if (!q) return true;
        const full = `${u.firstName} ${u.lastName}`.toLowerCase();
        return full.includes(q) || u.email.toLowerCase().includes(q);
      })
      .sort(compareUsers);
  }, [users, memberUuids, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    setPendingUuid(null);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (activeIndex >= candidates.length) setActiveIndex(Math.max(0, candidates.length - 1));
  }, [candidates.length, activeIndex]);

  if (!open || !squad) return null;

  async function handlePick(user: User) {
    if (pendingUuid) return;
    setPendingUuid(user.uuid);
    try {
      await onAdd(user.uuid);
      onClose();
    } catch {
      setPendingUuid(null);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(candidates.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = candidates[activeIndex];
      if (target) void handlePick(target);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-modal flex items-start justify-center bg-black/30 backdrop-blur-[2px] pt-[15vh]"
      onClick={onClose}
      role="presentation"
      data-cy="add-member-popover-backdrop"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800"
        onClick={(e) => e.stopPropagation()}
        data-cy="add-member-popover"
        role="dialog"
        aria-label={`Add member to ${squad.name}`}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-700">
          <Icon name="UserPlus" size="sm" className="text-slate-400" />
          <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
            Add to {squad.name}
          </span>
        </div>
        <div className="border-b border-slate-100 p-2 dark:border-slate-700">
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search by name or email…"
            data-cy="add-member-search"
          />
        </div>
        <div ref={listRef} className="max-h-72 overflow-y-auto py-1" role="listbox">
          {candidates.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
              {users.length === memberUuids.size
                ? 'Everyone is already in this squad.'
                : 'No users match your search.'}
            </div>
          )}
          {candidates.map((u, i) => {
            const isActive = i === activeIndex;
            const isPending = pendingUuid === u.uuid;
            return (
              <button
                key={u.uuid}
                type="button"
                role="option"
                aria-selected={isActive}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => void handlePick(u)}
                disabled={pendingUuid != null}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors disabled:opacity-50 ${
                  isActive
                    ? 'bg-brand-50 dark:bg-brand-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'
                }`}
                data-cy="add-member-option"
                data-user-uuid={u.uuid}
              >
                <Avatar
                  name={`${u.firstName} ${u.lastName}`}
                  src={u.avatarUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-slate-900 dark:text-white">
                    {u.firstName} {u.lastName}
                  </div>
                  <div className="truncate text-xs text-slate-400 dark:text-slate-500">
                    {u.email}
                  </div>
                </div>
                {isPending ? (
                  <Spinner size="sm" />
                ) : (
                  isActive && (
                    <span className="text-xs text-slate-400 dark:text-slate-500">↵</span>
                  )
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
