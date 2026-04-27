import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, DialogFieldLabel, Button, Input, Select, Textarea } from '@/ui/primitives';
import { useCreateTask } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { useSpaces } from '@/core/hooks/use-spaces';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import {
  TaskPriority,
  User,
} from '@/core/types/domain';
import { PriorityChip } from '@/ui/composites/shared/form-fields';
import { Avatar } from '@/ui/primitives';

interface Props {
  projectUuid?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateTaskDialog({ projectUuid: initialProjectUuid, open, onOpenChange }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('TASK');
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.None);
  const [spaceUuid, setSpaceUuid] = useState('');
  const [projectUuid, setProjectUuid] = useState(initialProjectUuid ?? '');
  const createTask = useCreateTask();
  const { workspace } = useCurrentWorkspace();
  const workspaceUuid = workspace?.uuid;
  const { data: spacesData } = useSpaces(workspaceUuid);
  const spaces = spacesData?.items ?? [];
  const { data: projectsData } = useProjectsForWorkspace(workspaceUuid);
  const allProjects = projectsData?.items ?? [];

  const spaceIdByUuid = useMemo(() => {
    const m = new Map<string, number>();
    spaces.forEach((s) => m.set(s.uuid, s.id));
    return m;
  }, [spaces]);

  useEffect(() => {
    if (!initialProjectUuid || allProjects.length === 0) return;
    const p = allProjects.find((x) => x.uuid === initialProjectUuid);
    if (!p) return;
    setProjectUuid(p.uuid);
    const space = spaces.find((s) => s.id === p.spaceId);
    if (space) setSpaceUuid(space.uuid);
  }, [initialProjectUuid, allProjects, spaces]);

  const projectsForSpace = useMemo(() => {
    if (!spaceUuid) return [];
    const sid = spaceIdByUuid.get(spaceUuid);
    if (sid == null) return [];
    return allProjects.filter((p) => p.spaceId === sid);
  }, [allProjects, spaceUuid, spaceIdByUuid]);

  function resetForm() {
    setTitle('');
    setDescription('');
    setType('TASK');
    setPriority(TaskPriority.None);
    setSpaceUuid('');
    setProjectUuid(initialProjectUuid ?? '');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !projectUuid) return;

    await createTask.mutateAsync({
      projectUuid,
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      priority,
    });
    resetForm();
    onOpenChange(false);
  }

  const canSubmit = !!title.trim() && !!projectUuid && !createTask.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="Create task"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            type="submit"
            form="create-task-form"
            data-cy="create-task-submit"
            disabled={!canSubmit}
          >
            {createTask.isPending ? 'Creating…' : 'Create task'}
          </Button>
        </>
      }
    >
      <form id="create-task-form" onSubmit={submit} data-cy="create-task-form" className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <DialogFieldLabel>Space</DialogFieldLabel>
            <Select
              data-cy="create-task-space"
              value={spaceUuid}
              onChange={(e) => {
                setSpaceUuid(e.target.value);
                setProjectUuid('');
              }}
            >
              <option value="">Select a space…</option>
              {spaces.map((s) => (
                <option key={s.uuid} value={s.uuid}>{s.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <DialogFieldLabel>Project</DialogFieldLabel>
            <Select
              data-cy="create-task-project"
              value={projectUuid}
              disabled={!spaceUuid}
              onChange={(e) => {
                setProjectUuid(e.target.value);
              }}
            >
              <option value="">{spaceUuid ? 'Select a project…' : 'Pick a space first'}</option>
              {projectsForSpace.map((p) => (
                <option key={p.uuid} value={p.uuid}>{p.name}</option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <DialogFieldLabel>Title</DialogFieldLabel>
          <Input data-cy="task-title-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to be done?" autoFocus />
        </div>
        <div>
          <DialogFieldLabel>Description</DialogFieldLabel>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <DialogFieldLabel>Type</DialogFieldLabel>
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="TASK">Task</option>
              <option value="BUG">Bug</option>
              <option value="EPIC">Epic</option>
            </Select>
          </div>
          <div>
            <DialogFieldLabel>Priority</DialogFieldLabel>
            <div className="flex h-9 items-center rounded-md border border-slate-200 px-1 dark:border-slate-700">
              <PriorityChip value={priority} onChange={setPriority} dataCy="create-task-priority" />
            </div>
          </div>
        </div>

        {createTask.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
            {(createTask.error as Error).message}
          </div>
        )}
      </form>
    </Dialog>
  );
}
