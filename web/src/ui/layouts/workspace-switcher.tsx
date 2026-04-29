import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/ui/atoms';
import clsx from 'clsx';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useCreateWorkspace } from '@/core/hooks/use-workspaces';
import { useAuth } from '@/core/hooks/use-auth';
import { useToast } from '@/ui/composites/shared/toast';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function WorkspaceSwitcher() {
  const { workspace, workspaces, setWorkspace } = useCurrentWorkspace();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const createWs = useCreateWorkspace();
  const { user } = useAuth();
  const { success, error } = useToast();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  async function handleCreate() {
    if (!newName.trim() || !user?.uuid) return;
    try {
      const ws = await createWs.mutateAsync({ name: newName.trim(), ownerUuid: user.uuid });
      setWorkspace(ws.uuid);
      setNewName('');
      setCreating(false);
      setOpen(false);
      success('Workspace created');
    } catch (e) {
      error((e as Error).message);
    }
  }

  return (
    <div ref={panelRef} className="relative w-full">
      <button
        data-cy="workspace-switcher"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/5"
        aria-label={
          workspace ? `Switch workspace, currently ${workspace.name}` : 'Switch workspace'
        }
        aria-expanded={open}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-brand-400 to-brand-600 text-xs font-bold text-white shadow-sm shadow-brand-900/30">
          {workspace ? initials(workspace.name) : '…'}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white">
            {workspace?.name ?? 'Loading…'}
          </div>
          <div className="truncate text-[10px] text-slate-400">
            {workspaces.length} workspace{workspaces.length === 1 ? '' : 's'}
          </div>
        </div>
        <Icon name="ChevronsUpDown" size="sm" className="shrink-0 text-slate-500" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-2 right-2 top-full z-30 mt-1 overflow-hidden rounded-md border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800"
        >
          <div className="max-h-64 overflow-y-auto py-1">
            {workspaces.map((ws) => {
              const selected = ws.uuid === workspace?.uuid;
              return (
                <button
                  key={ws.uuid}
                  data-cy={`workspace-option-${ws.uuid}`}
                  onClick={() => {
                    setWorkspace(ws.uuid);
                    setOpen(false);
                  }}
                  className={clsx(
                    'flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm transition-colors',
                    selected
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700',
                  )}
                  role="menuitemradio"
                  aria-checked={selected}
                >
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-gradient-to-br from-brand-400 to-brand-600 text-[10px] font-bold text-white">
                    {initials(ws.name)}
                  </div>
                  <span className="truncate flex-1">{ws.name}</span>
                  {selected && <Icon name="Check" size="sm" className="shrink-0" />}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-200 dark:border-slate-700">
            {creating ? (
              <div className="flex items-center gap-1.5 p-2">
                <input
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreate();
                    if (e.key === 'Escape') {
                      setCreating(false);
                      setNewName('');
                    }
                  }}
                  placeholder="Workspace name"
                  className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 outline-none focus:border-brand focus:ring-1 focus:ring-brand dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  aria-label="New workspace name"
                />
                <button
                  onClick={() => void handleCreate()}
                  disabled={!newName.trim() || createWs.isPending}
                  className="shrink-0 whitespace-nowrap rounded bg-brand px-2 py-1 text-xs font-medium text-white disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            ) : (
              <button
                data-cy="create-workspace-btn"
                onClick={() => setCreating(true)}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <Icon name="Plus" size="sm" />
                <span>New workspace</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
