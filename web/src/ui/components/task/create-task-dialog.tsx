import { useState } from 'react';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input, Select, Textarea } from '@/ui/primitives/input';
import { useCreateTask } from '@/core/hooks/use-tasks';

interface Props {
  projectUuid: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateTaskDialog({ projectUuid, open, onOpenChange }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('TASK');
  const [priority, setPriority] = useState('NONE');
  const createTask = useCreateTask();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await createTask.mutateAsync({
      projectUuid,
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      priority,
    });
    setTitle('');
    setDescription('');
    setType('TASK');
    setPriority('NONE');
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Create task">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-600">Title</label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to be done?" autoFocus />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-600">Description</label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-600">Type</label>
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="TASK">Task</option>
              <option value="BUG">Bug</option>
              <option value="EPIC">Epic</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-600">Priority</label>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="NONE">None</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          </div>
        </div>

        {createTask.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
            {(createTask.error as Error).message}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={createTask.isPending}>
            {createTask.isPending ? 'Creating…' : 'Create task'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
