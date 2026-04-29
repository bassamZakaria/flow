import { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogFieldLabel,
  Button,
  Input,
  Textarea,
  Select,
} from '@/ui/primitives';
import { Icon } from '@/ui/atoms/icon';
import { useConcludeDemo } from '@/core/hooks/use-demos';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useAuth } from '@/core/hooks/use-auth';
import type { Task } from '@/core/types/domain';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialProjectUuid?: string | null;
  initialTaskUuids?: string[];
}

interface SelectedRow {
  taskUuid: string;
  durationMinutes: number;
  durationOverridden: boolean;
  note: string;
}

function isoLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ConcludeDemoDialog({
  open,
  onOpenChange,
  initialProjectUuid,
  initialTaskUuids = [],
}: Props) {
  const { workspace } = useCurrentWorkspace();
  const projectsQuery = useProjectsForWorkspace(workspace?.uuid);
  const { user: currentUser } = useAuth();
  const conclude = useConcludeDemo();

  const [projectUuid, setProjectUuid] = useState<string>(initialProjectUuid ?? '');
  const [title, setTitle] = useState<string>('');
  const [heldAtLocal, setHeldAtLocal] = useState<string>(isoLocal(new Date()));
  const [totalDuration, setTotalDuration] = useState<number>(60);
  const [sessionNote, setSessionNote] = useState<string>('');
  const [rows, setRows] = useState<SelectedRow[]>(
    initialTaskUuids.map((u) => ({
      taskUuid: u,
      durationMinutes: 0,
      durationOverridden: false,
      note: '',
    })),
  );

  const tasksQuery = useTasksForProject(projectUuid || undefined);

  const projects = projectsQuery.data?.items ?? [];
  const tasks = tasksQuery.data?.items ?? [];
  const projectName = useMemo(
    () => projects.find((p) => p.uuid === projectUuid)?.name,
    [projects, projectUuid],
  );

  // Reset rows + title when project changes (only after the initial mount).
  useEffect(() => {
    if (!projectUuid) return;
    if (initialProjectUuid && projectUuid === initialProjectUuid) return;
    setRows([]);
  }, [projectUuid, initialProjectUuid]);

  // Default title when project name resolves and the user hasn't typed one.
  useEffect(() => {
    if (!title.trim() && projectName) {
      const yyyyMmDd = new Date(heldAtLocal).toISOString().slice(0, 10);
      setTitle(`${projectName} demo - ${yyyyMmDd}`);
    }
  }, [projectName, heldAtLocal, title]);

  // Recompute equal-split duration for non-overridden rows.
  useEffect(() => {
    setRows((current) => {
      const n = current.length;
      if (n === 0) return current;
      const overrideSum = current
        .filter((r) => r.durationOverridden)
        .reduce((acc, r) => acc + r.durationMinutes, 0);
      const defaultsCount = n - current.filter((r) => r.durationOverridden).length;
      const remaining = Math.max(defaultsCount, totalDuration - overrideSum);
      const baseShare = defaultsCount > 0 ? Math.max(1, Math.floor(remaining / defaultsCount)) : 0;

      let lastDefaultIndex = -1;
      for (let i = current.length - 1; i >= 0; i--) {
        if (!current[i].durationOverridden) {
          lastDefaultIndex = i;
          break;
        }
      }

      return current.map((r, i) => {
        if (r.durationOverridden) return r;
        if (i === lastDefaultIndex) {
          const remainder = remaining - baseShare * (defaultsCount - 1);
          return { ...r, durationMinutes: Math.max(1, remainder) };
        }
        return { ...r, durationMinutes: baseShare };
      });
    });
  }, [totalDuration, rows.length]);

  function addTask(taskUuid: string) {
    setRows((r) =>
      r.some((x) => x.taskUuid === taskUuid)
        ? r
        : [...r, { taskUuid, durationMinutes: 0, durationOverridden: false, note: '' }],
    );
  }
  function removeRow(taskUuid: string) {
    setRows((r) => r.filter((x) => x.taskUuid !== taskUuid));
  }
  function setRowDuration(taskUuid: string, minutes: number) {
    setRows((r) =>
      r.map((x) =>
        x.taskUuid === taskUuid
          ? { ...x, durationMinutes: minutes, durationOverridden: true }
          : x,
      ),
    );
  }
  function setRowNote(taskUuid: string, note: string) {
    setRows((r) => r.map((x) => (x.taskUuid === taskUuid ? { ...x, note } : x)));
  }

  const taskByUuid = useMemo(
    () => new Map<string, Task>(tasks.map((t) => [t.uuid, t])),
    [tasks],
  );

  const submitDisabled =
    !projectUuid ||
    !title.trim() ||
    totalDuration < 1 ||
    rows.length === 0 ||
    conclude.isPending ||
    !currentUser?.uuid;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitDisabled) return;
    conclude.mutate(
      {
        projectUuid,
        title: title.trim(),
        heldAt: new Date(heldAtLocal).toISOString(),
        totalDurationMinutes: totalDuration,
        sessionNote: sessionNote.trim() || null,
        concludedByUuid: currentUser!.uuid,
        tasks: rows.map((r) => ({
          taskUuid: r.taskUuid,
          durationMinutes: r.durationOverridden ? r.durationMinutes : undefined,
          note: r.note.trim() || null,
        })),
      },
      {
        onSuccess: () => {
          onOpenChange(false);
          setRows([]);
          setSessionNote('');
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Conclude demo"
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="conclude-demo-form"
            variant="primary"
            disabled={submitDisabled}
            data-cy="conclude-demo-submit"
          >
            {conclude.isPending ? 'Saving…' : 'Conclude demo'}
          </Button>
        </>
      }
    >
      <form id="conclude-demo-form" onSubmit={handleSubmit} className="space-y-6">
        <section className="space-y-3">
          <div>
            <DialogFieldLabel>Project</DialogFieldLabel>
            <Select
              aria-label="Project"
              value={projectUuid}
              onChange={(e) => setProjectUuid(e.target.value)}
              className="min-w-0 flex-1"
              disabled={Boolean(initialProjectUuid)}
            >
              <option value="">Select a project…</option>
              {projects.map((p) => (
                <option key={p.uuid} value={p.uuid}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <DialogFieldLabel>Title</DialogFieldLabel>
            <Input
              aria-label="Demo title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              required
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="min-w-0 flex-1">
              <DialogFieldLabel>Held at</DialogFieldLabel>
              <Input
                aria-label="Held at"
                type="datetime-local"
                value={heldAtLocal}
                onChange={(e) => setHeldAtLocal(e.target.value)}
              />
            </div>
            <div className="min-w-0 flex-1">
              <DialogFieldLabel>Total duration (minutes)</DialogFieldLabel>
              <Input
                aria-label="Total duration in minutes"
                type="number"
                min={1}
                value={totalDuration}
                onChange={(e) => setTotalDuration(Math.max(1, Number(e.target.value) || 1))}
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Per-task durations don't need to add up to the total.
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <DialogFieldLabel>Tasks</DialogFieldLabel>
          <Select
            aria-label="Add task to demo"
            value=""
            onChange={(e) => {
              if (e.target.value) addTask(e.target.value);
            }}
            className="min-w-0 flex-1"
            disabled={!projectUuid}
          >
            <option value="">{projectUuid ? 'Add a task…' : 'Pick a project first'}</option>
            {tasks
              .filter((t) => !rows.some((r) => r.taskUuid === t.uuid))
              .map((t) => (
                <option key={t.uuid} value={t.uuid}>
                  {t.title}
                </option>
              ))}
          </Select>

          <ul className="space-y-2">
            {rows.map((r) => {
              const task = taskByUuid.get(r.taskUuid);
              return (
                <li
                  key={r.taskUuid}
                  className="flex flex-wrap items-start gap-2 rounded-md border border-slate-200 p-2 dark:border-slate-700"
                >
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-900 dark:text-slate-100">
                    {task?.title ?? r.taskUuid}
                  </span>
                  <div className="shrink-0">
                    <label htmlFor={`dur-${r.taskUuid}`} className="sr-only">
                      Duration in minutes
                    </label>
                    <Input
                      id={`dur-${r.taskUuid}`}
                      type="number"
                      min={1}
                      value={r.durationMinutes || 1}
                      onChange={(e) =>
                        setRowDuration(r.taskUuid, Math.max(1, Number(e.target.value) || 1))
                      }
                      className="w-24"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeRow(r.taskUuid)}
                    aria-label={`Remove ${task?.title ?? 'task'}`}
                    className="shrink-0"
                  >
                    <Icon name="X" size="sm" />
                  </Button>
                  <Textarea
                    aria-label="Per-task note"
                    value={r.note}
                    onChange={(e) => setRowNote(r.taskUuid, e.target.value)}
                    placeholder="Optional comment for this task…"
                    rows={2}
                    className="min-w-0 basis-full"
                  />
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <DialogFieldLabel>Session note (optional)</DialogFieldLabel>
          <Textarea
            aria-label="Session note"
            value={sessionNote}
            onChange={(e) => setSessionNote(e.target.value)}
            rows={3}
            placeholder="Anything noteworthy about the demo overall…"
          />
        </section>

        {conclude.error && (
          <p className="text-xs text-red-600 dark:text-red-400">
            {(conclude.error as Error).message ?? 'Failed to conclude the demo.'}
          </p>
        )}
      </form>
    </Dialog>
  );
}
