import { useMemo, useState } from 'react';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import {
  useClickupConflicts,
  useClickupHierarchy,
  useClickupIntegration,
  useClickupMappings,
  useClickupMappingStatuses,
  useClickupRuns,
  useCreateClickupMapping,
  useDeleteClickupIntegration,
  useDeleteClickupMapping,
  useResolveClickupConflict,
  useSaveClickupIntegration,
  useTriggerClickupSync,
  useUpdateClickupMapping,
} from '@/core/hooks/use-clickup-sync';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import type { ClickupListMapping, ClickupSyncRun } from '@/core/types/clickup-sync';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogFieldLabel,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Spinner,
} from '@/ui/primitives';

const FLOW_STATUSES = ['TODO', 'ACTIVE', 'DONE', 'CANCELLED'] as const;

function formatDate(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString() : '—';
}

function errorMessage(err: unknown): string | null {
  if (!err) return null;
  return err instanceof Error ? err.message : 'Something went wrong';
}

// ---------------------------------------------------------------- Connection

function ConnectionCard({ workspaceUuid }: { workspaceUuid: string }) {
  const { data: integration, isLoading } = useClickupIntegration(workspaceUuid);
  const save = useSaveClickupIntegration(workspaceUuid);
  const disconnect = useDeleteClickupIntegration(workspaceUuid);
  const [token, setToken] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (isLoading) {
    return (
      <Card className="p-4">
        <Skeleton className="h-20 w-full" />
      </Card>
    );
  }

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Connection</h2>
        {integration?.connected && integration.authError && (
          <Badge tone="text-red-600" className="shrink-0">
            Token invalid — reconnect
          </Badge>
        )}
      </div>

      {integration?.connected ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-600 dark:text-slate-300">Connected to</span>
            <span className="truncate font-medium">{integration.clickupTeamName}</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Last sync: {formatDate(integration.lastSyncAt)}
          </p>
          <Button
            variant="secondary"
            onClick={() => setConfirmOpen(true)}
            aria-label="Disconnect ClickUp"
          >
            Disconnect
          </Button>
          <Dialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Disconnect ClickUp?"
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  disabled={disconnect.isPending}
                  onClick={() =>
                    disconnect.mutate(undefined, { onSuccess: () => setConfirmOpen(false) })
                  }
                >
                  Disconnect
                </Button>
              </div>
            }
          >
            <p className="text-sm text-slate-600 dark:text-slate-300">
              List mappings and sync history will be removed. Synced tasks stay in Flow.
            </p>
          </Dialog>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (token.trim()) save.mutate(token.trim(), { onSuccess: () => setToken('') });
          }}
        >
          <div className="min-w-0 flex-1">
            <DialogFieldLabel>ClickUp personal API token</DialogFieldLabel>
            <Input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="pk_…"
              aria-label="ClickUp personal API token"
            />
          </div>
          <Button type="submit" disabled={save.isPending || !token.trim()}>
            {save.isPending ? <Spinner /> : null}
            Connect
          </Button>
        </form>
      )}
      {errorMessage(save.error) && (
        <p className="text-sm text-red-600 dark:text-red-400">{errorMessage(save.error)}</p>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ Mappings

function AddMappingDialog({
  workspaceUuid,
  open,
  onOpenChange,
}: {
  workspaceUuid: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: hierarchy, isLoading } = useClickupHierarchy(workspaceUuid, open);
  const { data: projects } = useProjectsForWorkspace(workspaceUuid);
  const create = useCreateClickupMapping(workspaceUuid);
  const [spaceId, setSpaceId] = useState('');
  const [folderId, setFolderId] = useState('');
  const [listId, setListId] = useState('');
  const [target, setTarget] = useState<'new' | 'existing'>('new');
  const [projectUuid, setProjectUuid] = useState('');

  const space = hierarchy?.find((s) => s.id === spaceId);
  const lists = useMemo(() => {
    if (!space) return [];
    if (folderId) return space.folders.find((f) => f.id === folderId)?.lists ?? [];
    return space.lists;
  }, [space, folderId]);
  const selectedList = lists.find((l) => l.id === listId);

  const reset = () => {
    setSpaceId('');
    setFolderId('');
    setListId('');
    setTarget('new');
    setProjectUuid('');
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title="Add ClickUp list"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={
              create.isPending || !selectedList || (target === 'existing' && !projectUuid)
            }
            onClick={() => {
              if (!selectedList) return;
              create.mutate(
                {
                  clickupListId: selectedList.id,
                  clickupListName: selectedList.name,
                  projectUuid: target === 'existing' ? projectUuid : undefined,
                },
                {
                  onSuccess: () => {
                    reset();
                    onOpenChange(false);
                  },
                },
              );
            }}
          >
            {create.isPending ? <Spinner /> : null}
            Add list
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="min-w-0 flex-1">
              <DialogFieldLabel>Space</DialogFieldLabel>
              <Select
                value={spaceId}
                onChange={(e) => {
                  setSpaceId(e.target.value);
                  setFolderId('');
                  setListId('');
                }}
                aria-label="ClickUp space"
              >
                <option value="">Select a space…</option>
                {(hierarchy ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0 flex-1">
              <DialogFieldLabel>Folder (optional)</DialogFieldLabel>
              <Select
                value={folderId}
                onChange={(e) => {
                  setFolderId(e.target.value);
                  setListId('');
                }}
                disabled={!space}
                aria-label="ClickUp folder"
              >
                <option value="">No folder</option>
                {(space?.folders ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <DialogFieldLabel>List</DialogFieldLabel>
            <Select
              value={listId}
              onChange={(e) => setListId(e.target.value)}
              disabled={!space}
              aria-label="ClickUp list"
            >
              <option value="">Select a list…</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <DialogFieldLabel>Sync into</DialogFieldLabel>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="cu-target"
                  checked={target === 'new'}
                  onChange={() => setTarget('new')}
                />
                New project named after the list
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="cu-target"
                  checked={target === 'existing'}
                  onChange={() => setTarget('existing')}
                />
                Existing project
              </label>
            </div>
            {target === 'existing' && (
              <Select
                value={projectUuid}
                onChange={(e) => setProjectUuid(e.target.value)}
                aria-label="Target project"
              >
                <option value="">Select a project…</option>
                {(projects?.items ?? []).map((p) => (
                  <option key={p.uuid} value={p.uuid}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
          {errorMessage(create.error) && (
            <p className="text-sm text-red-600 dark:text-red-400">{errorMessage(create.error)}</p>
          )}
        </div>
      )}
    </Dialog>
  );
}

function StatusMappingDialog({
  workspaceUuid,
  mapping,
  onClose,
}: {
  workspaceUuid: string;
  mapping: ClickupListMapping | null;
  onClose: () => void;
}) {
  const { data: statuses, isLoading } = useClickupMappingStatuses(workspaceUuid, mapping?.uuid);
  const update = useUpdateClickupMapping(workspaceUuid);
  const [overrides, setOverrides] = useState<Record<string, string>>({});

  const effectiveFor = (name: string, fallback: string) =>
    overrides[name.toLowerCase()] ?? mapping?.statusOverrides[name.toLowerCase()] ?? fallback;

  return (
    <Dialog
      open={Boolean(mapping)}
      onOpenChange={(o) => {
        if (!o) {
          setOverrides({});
          onClose();
        }
      }}
      title={`Status mapping — ${mapping?.clickupListName ?? ''}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={update.isPending || !mapping}
            onClick={() => {
              if (!mapping) return;
              const merged = { ...mapping.statusOverrides, ...overrides };
              update.mutate(
                { uuid: mapping.uuid, statusOverrides: merged },
                {
                  onSuccess: () => {
                    setOverrides({});
                    onClose();
                  },
                },
              );
            }}
          >
            {update.isPending ? <Spinner /> : null}
            Save mapping
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="space-y-2">
          {(statuses ?? []).map((s) => (
            <div key={s.name} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
              <Badge className="shrink-0 text-xs">{s.type}</Badge>
              <Select
                className="w-36"
                value={effectiveFor(s.name, s.effective)}
                onChange={(e) =>
                  setOverrides((prev) => ({ ...prev, [s.name.toLowerCase()]: e.target.value }))
                }
                aria-label={`Flow status for ${s.name}`}
              >
                {FLOW_STATUSES.map((fs) => (
                  <option key={fs} value={fs}>
                    {fs}
                  </option>
                ))}
              </Select>
            </div>
          ))}
          {errorMessage(update.error) && (
            <p className="text-sm text-red-600 dark:text-red-400">{errorMessage(update.error)}</p>
          )}
        </div>
      )}
    </Dialog>
  );
}

function MappingsCard({ workspaceUuid }: { workspaceUuid: string }) {
  const { data: integration } = useClickupIntegration(workspaceUuid);
  const { data: mappings, isLoading } = useClickupMappings(workspaceUuid);
  const remove = useDeleteClickupMapping(workspaceUuid);
  const [addOpen, setAddOpen] = useState(false);
  const [statusMapping, setStatusMapping] = useState<ClickupListMapping | null>(null);

  if (!integration?.connected) return null;

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Synced lists</h2>
        <Button onClick={() => setAddOpen(true)}>Add list</Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : !mappings?.length ? (
        <EmptyState
          title="No lists mapped yet"
          description="Pick the ClickUp lists you want to sync into Flow projects."
        />
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-700">
          {mappings.map((m) => (
            <li key={m.uuid} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {m.clickupListName}
              </span>
              <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">→</span>
              <span className="min-w-0 flex-1 truncate text-sm">{m.projectName}</span>
              <Button variant="secondary" size="sm" onClick={() => setStatusMapping(m)}>
                Edit statuses
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={remove.isPending}
                onClick={() => remove.mutate(m.uuid)}
                aria-label={`Remove mapping for ${m.clickupListName}`}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AddMappingDialog workspaceUuid={workspaceUuid} open={addOpen} onOpenChange={setAddOpen} />
      <StatusMappingDialog
        workspaceUuid={workspaceUuid}
        mapping={statusMapping}
        onClose={() => setStatusMapping(null)}
      />
    </Card>
  );
}

// ---------------------------------------------------------------------- Sync

function runSummary(run: ClickupSyncRun): string {
  if (run.status === 'FAILED') return run.error ?? 'Failed';
  if (run.status === 'RUNNING') return 'Running…';
  const s = run.stats;
  if (!s) return 'Completed';
  return `${s.created} created · ${s.updated} updated · ${s.conflicts} conflicts · ${s.cancelled} cancelled · ${s.comments} comments · ${s.timeEntries} time entries · ${s.errors.length} errors`;
}

function SyncCard({ workspaceUuid }: { workspaceUuid: string }) {
  const { data: integration } = useClickupIntegration(workspaceUuid);
  const { data: mappings } = useClickupMappings(workspaceUuid);
  const { data: runs, isLoading: runsLoading } = useClickupRuns(workspaceUuid);
  const { data: conflicts } = useClickupConflicts(workspaceUuid);
  const trigger = useTriggerClickupSync(workspaceUuid);
  const resolve = useResolveClickupConflict(workspaceUuid);
  const [showAllRuns, setShowAllRuns] = useState(false);

  if (!integration?.connected) return null;

  const running = Boolean(runs?.some((r) => r.status === 'RUNNING'));
  const visibleRuns = showAllRuns ? runs ?? [] : (runs ?? []).slice(0, 5);

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Sync</h2>
        <Button
          disabled={trigger.isPending || running || !mappings?.length || integration.authError}
          onClick={() => trigger.mutate()}
        >
          {running ? <Spinner /> : null}
          {running ? 'Syncing…' : 'Sync now'}
        </Button>
      </div>
      {errorMessage(trigger.error) && (
        <p className="text-sm text-red-600 dark:text-red-400">{errorMessage(trigger.error)}</p>
      )}

      {runsLoading ? (
        <Skeleton className="h-12 w-full" />
      ) : !runs?.length ? (
        <EmptyState title="No syncs yet" description="Run your first sync to pull tasks from ClickUp." />
      ) : (
        <ul className="space-y-1">
          {visibleRuns.map((run) => (
            <li key={run.uuid} className="flex flex-wrap items-center gap-2 text-xs">
              <Badge
                tone={
                  run.status === 'FAILED'
                    ? 'text-red-600'
                    : run.status === 'RUNNING'
                      ? 'text-blue-600'
                      : 'text-emerald-600'
                }
                className="shrink-0"
              >
                {run.status}
              </Badge>
              <span className="shrink-0 text-slate-500 dark:text-slate-400">
                {formatDate(run.startedAt)}
              </span>
              <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">
                {runSummary(run)}
              </span>
            </li>
          ))}
          {(runs?.length ?? 0) > 5 && !showAllRuns && (
            <li>
              <Button variant="ghost" size="sm" onClick={() => setShowAllRuns(true)}>
                Show more
              </Button>
            </li>
          )}
        </ul>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Conflicts</h3>
        {!conflicts?.length ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No open conflicts. Tasks edited in both Flow and ClickUp will show up here.
          </p>
        ) : (
          <ul className="space-y-2">
            {conflicts.map((c) => (
              <li
                key={c.uuid}
                className="space-y-2 rounded-md border border-amber-200 p-3 dark:border-amber-700"
              >
                <p className="truncate text-sm font-medium">{c.taskTitle}</p>
                <div className="space-y-1">
                  {c.fieldDiffs.map((d) => (
                    <div key={d.field} className="flex flex-wrap gap-2 text-xs">
                      <span className="w-24 shrink-0 font-medium text-slate-500 dark:text-slate-400">
                        {d.field}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        Flow: {String(d.flowValue ?? '—')}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        ClickUp: {String(d.clickupValue ?? '—')}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={resolve.isPending}
                    onClick={() => resolve.mutate({ uuid: c.uuid, resolution: 'KEEP_FLOW' })}
                  >
                    Keep Flow
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={resolve.isPending}
                    onClick={() => resolve.mutate({ uuid: c.uuid, resolution: 'TAKE_CLICKUP' })}
                  >
                    Take ClickUp
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------- Page

export function WorkspaceSettingsClickupPage() {
  const { workspace } = useCurrentWorkspace();

  if (!workspace) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">ClickUp sync</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Pull tasks from ClickUp into Flow projects. One-way sync — changes made in ClickUp win;
          tasks edited in both places are flagged for review below.
        </p>
      </header>
      <ConnectionCard workspaceUuid={workspace.uuid} />
      <MappingsCard workspaceUuid={workspace.uuid} />
      <SyncCard workspaceUuid={workspace.uuid} />
    </div>
  );
}
