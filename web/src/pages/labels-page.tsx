import { useState } from 'react';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
import { useLabels, useCreateLabel, useUpdateLabel, useDeleteLabel } from '@/core/hooks/use-labels';
import { Label } from '@/core/types/domain';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Input } from '@/ui/primitives/input';
import { Skeleton } from '@/ui/components/shared/skeleton';

const PRESET_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4',
  '#3b82f6', '#8b5cf6', '#ec4899', '#6b7280', '#14b8a6',
];

export function LabelsPage() {
  const { data: wsData } = useWorkspaces();
  const workspace = wsData?.items?.[0];

  const { data: labelsData, isLoading } = useLabels(workspace?.uuid);
  const labels = labelsData?.items ?? [];

  const createLabel = useCreateLabel();
  const updateLabel = useUpdateLabel();
  const deleteLabel = useDeleteLabel();

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(PRESET_COLORS[0]);

  const [search, setSearch] = useState('');
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');

  const filteredLabels = search
    ? labels.filter((l) => l.name.toLowerCase().includes(search.toLowerCase()))
    : labels;

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !workspace) return;
    createLabel.mutate(
      { workspaceUuid: workspace.uuid, name: newName.trim(), color: newColor },
      { onSuccess: () => { setNewName(''); setShowCreate(false); } },
    );
  }

  function startEdit(label: Label) {
    setEditingUuid(label.uuid);
    setEditName(label.name);
    setEditColor(label.color);
  }

  function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUuid || !editName.trim()) return;
    updateLabel.mutate(
      { uuid: editingUuid, name: editName.trim(), color: editColor },
      { onSuccess: () => setEditingUuid(null) },
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
            <Tag size={20} />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Labels</h1>
          <span className="text-sm text-slate-500 dark:text-slate-400">({labels.length})</span>
        </div>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus size={14} /> New label
        </Button>
      </div>

      {labels.length > 5 && (
        <Input
          placeholder="Search labels..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
      )}

      {showCreate && (
        <Card className="p-4">
          <form onSubmit={handleCreate} className="flex items-end gap-3">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Name</label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Label name" autoFocus />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Color</label>
              <div className="flex gap-1">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    className={`h-7 w-7 rounded-full border-2 ${newColor === c ? 'border-slate-900 dark:border-white' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
            <Button size="sm" type="submit" disabled={createLabel.isPending || !newName.trim()}>
              Create
            </Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
          </form>
        </Card>
      )}

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
        </div>
      )}

      {!isLoading && labels.length === 0 && (
        <Card className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No labels yet. Create one to start organizing tasks.
        </Card>
      )}

      <div className="space-y-2">
        {filteredLabels.map((label) => (
          <Card key={label.uuid} className="flex items-center gap-3 p-3">
            {editingUuid === label.uuid ? (
              <form onSubmit={handleUpdate} className="flex flex-1 items-end gap-3">
                <div className="flex-1">
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                </div>
                <div className="flex gap-1">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditColor(c)}
                      className={`h-6 w-6 rounded-full border-2 ${editColor === c ? 'border-slate-900 dark:border-white' : 'border-transparent'}`}
                      style={{ backgroundColor: c }}
                      aria-label={c}
                    />
                  ))}
                </div>
                <Button size="sm" type="submit" disabled={updateLabel.isPending}>Save</Button>
                <Button size="sm" variant="ghost" type="button" onClick={() => setEditingUuid(null)}>Cancel</Button>
              </form>
            ) : (
              <>
                <div
                  className="h-4 w-4 rounded-full"
                  style={{ backgroundColor: label.color }}
                />
                <span className="flex-1 text-sm font-medium text-slate-900 dark:text-white">{label.name}</span>
                <button
                  onClick={() => startEdit(label)}
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300"
                  aria-label="Edit label"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={() => deleteLabel.mutate(label.uuid)}
                  className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                  aria-label="Delete label"
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
