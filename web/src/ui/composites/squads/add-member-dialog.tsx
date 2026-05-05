// Inline member-multi-select — lifted from squads-page.tsx during the tree-table redesign.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/ui/atoms';
import { Avatar, Button, Dialog, Input, Select } from '@/ui/primitives';
import { Squad, SquadMember, SquadRole, User } from '@/core/types/domain';
import { useToast } from '@/ui/composites/shared/toast';

function compareUsers(a: User, b: User) {
  const aFull = `${a.firstName} ${a.lastName}`.toLowerCase();
  const bFull = `${b.firstName} ${b.lastName}`.toLowerCase();
  return aFull.localeCompare(bFull);
}

function MemberMultiSelect({
  users,
  selectedUuids,
  onChange,
}: {
  users: User[];
  selectedUuids: string[];
  onChange: (uuids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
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
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
    else setQuery('');
  }, [open]);

  const selectedSet = useMemo(() => new Set(selectedUuids), [selectedUuids]);
  const selectedUsers = useMemo(
    () => users.filter((u) => selectedSet.has(u.uuid)).sort(compareUsers),
    [users, selectedSet],
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q
      ? users.filter((u) => {
          const full = `${u.firstName} ${u.lastName}`.toLowerCase();
          return full.includes(q) || u.email.toLowerCase().includes(q);
        })
      : users;
    return [...base].sort(compareUsers);
  }, [users, query]);

  function toggle(uuid: string) {
    if (selectedSet.has(uuid)) {
      onChange(selectedUuids.filter((u) => u !== uuid));
    } else {
      onChange([...selectedUuids, uuid]);
    }
  }

  function remove(uuid: string) {
    onChange(selectedUuids.filter((u) => u !== uuid));
  }

  return (
    <div ref={containerRef} className="relative flex-1 min-w-[200px]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[2rem] w-full flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-left text-xs focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-700"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {selectedUsers.length === 0 && (
          <span className="text-slate-400 dark:text-slate-500">Select users...</span>
        )}
        {selectedUsers.map((u) => (
          <span
            key={u.uuid}
            className="inline-flex items-center gap-1 rounded bg-slate-100 py-0.5 pl-0.5 pr-1.5 text-xs text-slate-700 dark:bg-slate-600 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} size="sm" />
            <span className="truncate max-w-[120px]">
              {u.firstName} {u.lastName}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                remove(u.uuid);
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-500 dark:hover:text-white"
              aria-label={`Remove ${u.firstName} ${u.lastName}`}
            >
              <Icon name="X" size={10} />
            </button>
          </span>
        ))}
        <span className="ml-auto pl-1 text-slate-400 dark:text-slate-500">
          <Icon name={open ? 'ChevronUp' : 'ChevronDown'} size={12} />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-600 dark:bg-slate-800">
          <div className="border-b border-slate-100 p-2 dark:border-slate-700">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search users..."
              className="h-7 w-full rounded border border-slate-200 bg-white px-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
            />
          </div>
          <div className="max-h-56 overflow-y-auto py-1" role="listbox">
            {matches.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                {users.length === 0 ? 'No users available' : 'No users match your search'}
              </div>
            )}
            {matches.map((u) => {
              const checked = selectedSet.has(u.uuid);
              return (
                <button
                  key={u.uuid}
                  type="button"
                  onClick={() => toggle(u.uuid)}
                  role="option"
                  aria-selected={checked}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700/60"
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded border ${
                      checked
                        ? 'border-brand bg-brand text-white'
                        : 'border-slate-300 dark:border-slate-500'
                    }`}
                  >
                    {checked && <Icon name="Check" size={10} />}
                  </span>
                  <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} size="sm" />
                  <span className="min-w-0 flex-1 truncate">
                    {u.firstName} {u.lastName}
                  </span>
                  <span className="truncate text-2xs text-slate-400 dark:text-slate-500">
                    {u.email}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface AddMemberDialogProps {
  open: boolean;
  squad: Squad | null;
  users: User[];
  members: SquadMember[];
  onClose: () => void;
  onAdd: (
    userUuid: string,
    role: SquadRole,
    capacityPercent: number,
  ) => Promise<void>;
}

export function AddMemberDialog({
  open,
  squad,
  users,
  members,
  onClose,
  onAdd,
}: AddMemberDialogProps) {
  const toast = useToast();
  const [selected, setSelected] = useState<string[]>([]);
  const [role, setRole] = useState<SquadRole>(SquadRole.Member);
  const [capacity, setCapacity] = useState<number>(100);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);

  const memberUuids = useMemo(() => new Set(members.map((m) => m.user.uuid)), [members]);
  const available = useMemo(
    () => users.filter((u) => !memberUuids.has(u.uuid)),
    [users, memberUuids],
  );

  function reset() {
    setSelected([]);
    setRole(SquadRole.Member);
    setCapacity(100);
    setProgress(null);
  }

  async function handleAdd() {
    if (!squad || selected.length === 0) return;
    const failedUuids: string[] = [];
    let ok = 0;
    for (let i = 0; i < selected.length; i++) {
      const uuid = selected[i];
      setProgress({ current: i + 1, total: selected.length });
      try {
        await onAdd(uuid, role, capacity);
        ok += 1;
      } catch {
        failedUuids.push(uuid);
      }
    }
    setProgress(null);
    if (ok > 0) {
      toast.success(
        ok === 1 ? `1 member added to ${squad.name}` : `${ok} members added to ${squad.name}`,
      );
    }
    if (failedUuids.length > 0) {
      const failedLabels = failedUuids.map((uuid) => {
        const u = users.find((u) => u.uuid === uuid);
        return u ? `${u.firstName} ${u.lastName}` : 'member';
      });
      toast.error(`Failed to add: ${failedLabels.join(', ')}`);
      setSelected(failedUuids);
      return;
    }
    reset();
    onClose();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          reset();
          onClose();
        }
      }}
      title={squad ? `Add member to ${squad.name}` : 'Add member'}
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => {
              reset();
              onClose();
            }}
            disabled={progress !== null}
          >
            Cancel
          </Button>
          <Button
            onClick={handleAdd}
            disabled={selected.length === 0 || progress !== null}
            data-cy="add-member-confirm"
          >
            {progress
              ? `Adding ${progress.current} of ${progress.total}…`
              : selected.length > 1
                ? `Add ${selected.length}`
                : 'Add'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <MemberMultiSelect users={available} selectedUuids={selected} onChange={setSelected} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Role
            </label>
            <Select
              value={role}
              onChange={(e) => setRole(e.target.value as SquadRole)}
              data-cy="add-member-role"
            >
              <option value={SquadRole.Member}>Member</option>
              <option value={SquadRole.Lead}>Lead</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Capacity
            </label>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                max={200}
                value={capacity}
                onChange={(e) =>
                  setCapacity(Math.max(0, Math.min(200, Number(e.target.value))))
                }
                data-cy="add-member-capacity"
                className="h-9"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">%</span>
            </div>
          </div>
        </div>
        {available.length === 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All users are already in this squad.
          </p>
        )}
      </div>
    </Dialog>
  );
}
