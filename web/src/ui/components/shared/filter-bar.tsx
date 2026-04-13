import { useState } from 'react';
import { Input, Select } from '@/ui/primitives/input';
import { Search, X } from 'lucide-react';
import { useUsers } from '@/core/hooks/use-users';

export interface FilterState {
  q: string;
  status: string;
  priority: string;
  type: string;
  assignee: string;
  label: string;
}

const EMPTY: FilterState = { q: '', status: '', priority: '', type: '', assignee: '', label: '' };

interface Props {
  value: FilterState;
  onChange: (f: FilterState) => void;
  labels?: Array<{ uuid: string; name: string; color: string }>;
}

export function FilterBar({ value, onChange, labels = [] }: Props) {
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const hasFilters = Object.values(value).some((v) => v !== '');

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
      <div className="relative flex-1 min-w-[200px]">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          placeholder="Search tasks…"
          value={value.q}
          onChange={(e) => onChange({ ...value, q: e.target.value })}
          className="pl-9 h-8 text-xs"
        />
      </div>

      <Select value={value.status} onChange={(e) => onChange({ ...value, status: e.target.value })} className="h-8 w-32 text-xs">
        <option value="">All statuses</option>
        <option value="TODO">To Do</option>
        <option value="ACTIVE">Active</option>
        <option value="DONE">Done</option>
        <option value="CANCELLED">Cancelled</option>
      </Select>

      <Select value={value.priority} onChange={(e) => onChange({ ...value, priority: e.target.value })} className="h-8 w-28 text-xs">
        <option value="">All priorities</option>
        <option value="URGENT">Urgent</option>
        <option value="HIGH">High</option>
        <option value="MEDIUM">Medium</option>
        <option value="LOW">Low</option>
        <option value="NONE">None</option>
      </Select>

      <Select value={value.type} onChange={(e) => onChange({ ...value, type: e.target.value })} className="h-8 w-24 text-xs">
        <option value="">All types</option>
        <option value="TASK">Task</option>
        <option value="BUG">Bug</option>
        <option value="EPIC">Epic</option>
      </Select>

      <Select value={value.assignee} onChange={(e) => onChange({ ...value, assignee: e.target.value })} className="h-8 w-36 text-xs">
        <option value="">All assignees</option>
        {users.map((u) => (
          <option key={u.uuid} value={u.uuid}>{u.firstName} {u.lastName}</option>
        ))}
      </Select>

      {labels.length > 0 && (
        <Select value={value.label} onChange={(e) => onChange({ ...value, label: e.target.value })} className="h-8 w-28 text-xs">
          <option value="">All tags</option>
          {labels.map((l) => (
            <option key={l.uuid} value={l.uuid}>{l.name}</option>
          ))}
        </Select>
      )}

      {hasFilters && (
        <button
          onClick={() => onChange(EMPTY)}
          className="flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
        >
          <X size={12} /> Clear
        </button>
      )}
    </div>
  );
}

export function useFilterState(): [FilterState, (f: FilterState) => void] {
  const [state, setState] = useState<FilterState>(EMPTY);
  return [state, setState];
}
