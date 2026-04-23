import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogFieldLabel } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input, Select, Textarea } from '@/ui/primitives/input';
import { useCreateTask } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { apiClient } from '@/core/api/client';
import { ProjectList, TaskPriority } from '@/core/types/domain';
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
  const createTask = useCreateTask();
  const { data: usersData } = useUsers();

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
    });
    setTitle('');
    setDescription('');
    setType('TASK');
    setPriority(TaskPriority.None);
    setAssigneeUuids([]);
    setListUuid('');
    onOpenChange(false);
  }

  const canSubmit = !!title.trim() && !createTask.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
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
          <div>
            <DialogFieldLabel>Assignee</DialogFieldLabel>
            <div className="flex h-9 items-center rounded-md border border-slate-200 px-1 dark:border-slate-700">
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
            <DialogFieldLabel>List</DialogFieldLabel>
            <Select value={listUuid} onChange={(e) => setListUuid(e.target.value)}>
              <option value="">No list</option>
              {(lists ?? []).map((l) => (
                <option key={l.uuid} value={l.uuid}>{l.name}</option>
              ))}
            </Select>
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
