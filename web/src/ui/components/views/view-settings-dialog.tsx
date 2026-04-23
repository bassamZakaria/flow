import { useEffect, useState } from 'react';
import { Dialog, DialogFieldLabel } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import type { SavedView, ViewVisibility } from '@/core/types/view';

interface Props {
  view: SavedView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (patch: { name: string; description?: string; visibility: ViewVisibility }) => void;
  pending: boolean;
}

export function ViewSettingsDialog({ view, open, onOpenChange, onSubmit, pending }: Props) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<ViewVisibility>('shared');

  useEffect(() => {
    if (open && view) {
      setName(view.name);
      setDescription(view.description ?? '');
      setVisibility(view.visibility);
    }
  }, [open, view]);

  const footer = (
    <div className="flex items-center justify-end gap-2">
      <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
      <Button
        onClick={() => onSubmit({ name: name.trim(), description: description.trim() || undefined, visibility })}
        disabled={!name.trim() || pending}
      >
        Save
      </Button>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="View settings" footer={footer}>
      <div className="space-y-4">
        <div>
          <DialogFieldLabel>Name</DialogFieldLabel>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div>
          <DialogFieldLabel>Description</DialogFieldLabel>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <DialogFieldLabel>Visibility</DialogFieldLabel>
          <Select value={visibility} onChange={(e) => setVisibility(e.target.value as ViewVisibility)}>
            <option value="shared">Shared — visible to everyone</option>
            <option value="private">Private — only you</option>
          </Select>
        </div>
      </div>
    </Dialog>
  );
}
