import { useState } from 'react';
import { CheckSquare, Plus, X } from 'lucide-react';
import { TaskChecklist } from '@/core/types/domain';
import {
  useChecklists,
  useAddChecklist,
  useAddChecklistItem,
  useUpdateChecklistItem,
  useRemoveChecklistItem,
} from '@/core/hooks/use-tasks';
import { Button } from '@/ui/primitives/button';
import { Input } from '@/ui/primitives/input';
import { InlineEmpty } from '@/ui/components/shared/empty-state';

interface Props {
  taskUuid: string;
}

export function ChecklistSection({ taskUuid }: Props) {
  const { data: checklists } = useChecklists(taskUuid);
  const addChecklist = useAddChecklist();
  const [showNewCl, setShowNewCl] = useState(false);
  const [newClName, setNewClName] = useState('');

  async function handleAddChecklist(e: React.FormEvent) {
    e.preventDefault();
    if (!newClName.trim()) return;
    await addChecklist.mutateAsync({ taskUuid, name: newClName.trim() });
    setNewClName('');
    setShowNewCl(false);
  }

  if (!checklists) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <CheckSquare size={16} />
          Checklists
        </div>
        <Button size="sm" variant="ghost" onClick={() => setShowNewCl(!showNewCl)}>
          <Plus size={14} /> Add checklist
        </Button>
      </div>

      {showNewCl && (
        <form onSubmit={handleAddChecklist} className="flex gap-2">
          <Input
            value={newClName}
            onChange={(e) => setNewClName(e.target.value)}
            placeholder="Checklist name…"
            autoFocus
            className="h-8 flex-1 text-xs"
          />
          <Button size="sm" type="submit" disabled={addChecklist.isPending || !newClName.trim()}>Add</Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => { setShowNewCl(false); setNewClName(''); }}>Cancel</Button>
        </form>
      )}

      {checklists.map((cl) => (
        <ChecklistCard key={cl.uuid} checklist={cl} />
      ))}

      {checklists.length === 0 && !showNewCl && (
        <InlineEmpty icon={CheckSquare}>
          No checklists — click <strong className="font-medium text-slate-500 dark:text-slate-400">Add checklist</strong> to create one
        </InlineEmpty>
      )}
    </div>
  );
}

function ChecklistCard({ checklist }: { checklist: TaskChecklist }) {
  const addItem = useAddChecklistItem();
  const updateItem = useUpdateChecklistItem();
  const removeItem = useRemoveChecklistItem();
  const [showAdd, setShowAdd] = useState(false);
  const [newItemName, setNewItemName] = useState('');

  const resolved = checklist.items.filter((i) => i.resolved).length;
  const total = checklist.items.length;
  const pct = total > 0 ? (resolved / total) * 100 : 0;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newItemName.trim()) return;
    await addItem.mutateAsync({ checklistUuid: checklist.uuid, name: newItemName.trim() });
    setNewItemName('');
  }

  return (
    <div className="rounded-md border border-slate-100 p-3 dark:border-slate-700">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {checklist.name}
          {total > 0 && (
            <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">
              {resolved}/{total}
            </span>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <div className="mb-2 h-1 w-full rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className={`h-1 rounded-full transition-all ${pct === 100 ? 'bg-green-500' : 'bg-brand-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {/* Items */}
      <div className="space-y-0.5">
        {checklist.items.map((item) => (
          <div key={item.uuid} className="group flex items-center gap-2 rounded px-1 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/50">
            <input
              type="checkbox"
              checked={item.resolved}
              onChange={() => updateItem.mutate({ uuid: item.uuid, resolved: !item.resolved })}
              className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand dark:border-slate-600 dark:bg-slate-800"
            />
            <span className={`flex-1 text-sm ${item.resolved ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-800 dark:text-slate-200'}`}>
              {item.name}
            </span>
            <button
              onClick={() => removeItem.mutate(item.uuid)}
              className="rounded p-0.5 text-slate-300 opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:text-red-400"
              aria-label={`Remove ${item.name}`}
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>

      {/* Add item */}
      {showAdd ? (
        <form onSubmit={handleAdd} className="mt-2 flex gap-2">
          <Input
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder="Add an item…"
            autoFocus
            className="h-7 flex-1 text-xs"
            onKeyDown={(e) => { if (e.key === 'Escape') { setShowAdd(false); setNewItemName(''); } }}
          />
          <Button size="sm" type="submit" disabled={addItem.isPending || !newItemName.trim()} className="h-7 text-xs">Add</Button>
        </form>
      ) : (
        <button
          onClick={() => setShowAdd(true)}
          className="mt-1.5 flex items-center gap-1 rounded px-1 py-1 text-xs text-slate-400 hover:text-brand-500 dark:text-slate-500 dark:hover:text-brand-400"
        >
          <Plus size={12} /> Add item
        </button>
      )}
    </div>
  );
}
