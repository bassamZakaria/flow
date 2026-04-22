import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input, Select, Textarea } from '@/ui/primitives/input';
import { useCreateTask } from '@/core/hooks/use-tasks';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useUsers } from '@/core/hooks/use-users';
import { apiClient } from '@/core/api/client';
import { Label, ProjectList, TaskPriority } from '@/core/types/domain';
import { PriorityChip } from '@/ui/components/shared/form-fields';
import { AssigneePicker } from '@/ui/components/task/assignee-picker';

interface Props {
  projectUuid: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateTaskDialog({ projectUuid, open, onOpenChange }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('TASK');
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.None);
  const [assigneeUuids, setAssigneeUuids] = useState<string[]>([]);
  const [listUuid, setListUuid] = useState('');
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const createTask = useCreateTask();
  const { data: usersData } = useUsers();

  const { workspace: ws } = useCurrentWorkspace();
  const { data: labels } = useQuery({
    queryKey: ['labels', ws?.uuid],
    queryFn: () => apiClient.get<Label[]>(`/workspaces/${ws!.uuid}/labels`),
    enabled: !!ws,
  });
  const { data: lists } = useQuery({
    queryKey: ['project-lists', projectUuid],
    queryFn: () => apiClient.get<ProjectList[]>(`/projects/${projectUuid}/lists`),
    enabled: !!projectUuid,
  });
  const users = usersData?.items ?? [];
  const selectedAssignees = useMemo(
    () => assigneeUuids
      .map((uuid) => users.find((u) => u.uuid === uuid))
      .filter((u): u is NonNullable<typeof u> => !!u),
    [assigneeUuids, users],
  );

  function toggleLabel(uuid: string) {
    setSelectedLabels((prev) =>
      prev.includes(uuid) ? prev.filter((l) => l !== uuid) : [...prev, uuid],
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await createTask.mutateAsync({
      projectUuid,
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      priority,
      // TODO: backend create endpoint only accepts a single assigneeUuid — send the
      // first picked assignee and drop the rest until multi-assignee create lands.
      assigneeUuid: assigneeUuids[0] || undefined,
      projectListUuid: listUuid || undefined,
      labelUuids: selectedLabels.length > 0 ? selectedLabels : undefined,
    });
    setTitle('');
    setDescription('');
    setType('TASK');
    setPriority(TaskPriority.None);
    setAssigneeUuids([]);
    setListUuid('');
    setSelectedLabels([]);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Create task">
      <form onSubmit={submit} data-cy="create-task-form" className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Title</label>
          <Input data-cy="task-title-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to be done?" autoFocus />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Description</label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Type</label>
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="TASK">Task</option>
              <option value="BUG">Bug</option>
              <option value="EPIC">Epic</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Priority</label>
            <div className="flex h-7 items-center">
              <PriorityChip value={priority} onChange={setPriority} dataCy="create-task-priority" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Assignee</label>
            <div className="flex h-7 items-center">
              <AssigneePicker
                users={users}
                assignees={selectedAssignees}
                onChange={setAssigneeUuids}
              />
            </div>
            {assigneeUuids.length > 1 && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                Only the first assignee will be saved on create. Add the rest after the task is created.
              </p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">List</label>
            <Select value={listUuid} onChange={(e) => setListUuid(e.target.value)}>
              <option value="">No list</option>
              {(lists ?? []).map((l) => (
                <option key={l.uuid} value={l.uuid}>{l.name}</option>
              ))}
            </Select>
          </div>
        </div>

        {/* Tags */}
        {labels && labels.length > 0 && (
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Tags</label>
            <div className="flex flex-wrap gap-1.5">
              {labels.map((l) => (
                <button
                  key={l.uuid}
                  type="button"
                  onClick={() => toggleLabel(l.uuid)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectedLabels.includes(l.uuid)
                      ? 'ring-2 ring-brand-400 ring-offset-1 dark:ring-offset-slate-800'
                      : 'opacity-60 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: l.color + '22', color: l.color }}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: l.color }} />
                  {l.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {createTask.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
            {(createTask.error as Error).message}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" data-cy="create-task-submit" disabled={createTask.isPending}>
            {createTask.isPending ? 'Creating…' : 'Create task'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
