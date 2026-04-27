import { useState } from 'react';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input } from '@/ui/primitives/input';
import { Spinner } from '@/ui/primitives/spinner';
import { useCreateWorkflow } from '@/core/hooks/use-workflows';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (uuid: string) => void;
}

export function NewWorkflowDialog({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const create = useCreateWorkflow();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const wf = await create.mutateAsync({ name: name.trim(), description: description.trim() || undefined });
    setName('');
    setDescription('');
    onClose();
    onCreated(wf.uuid);
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }} title="New workflow">
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Name</span>
          <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Workflow name" required autoFocus />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Description</span>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Workflow description" />
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={create.isPending || !name.trim()}>
            {create.isPending ? <Spinner size="sm" /> : 'Create'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
