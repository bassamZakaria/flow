import { useEffect, useRef, useState } from 'react';
import { Input, Select } from '@/ui/primitives/input';
import { ArrowDown, ArrowUp, Bookmark, ChevronDown, Flag, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { useUsers } from '@/core/hooks/use-users';
import { useViewsForProject, useCreateView, useDeleteView } from '@/core/hooks/use-views';
import { priorityIconColor } from '@/ui/components/shared/form-fields';
import { Avatar } from '@/ui/components/shared/avatar';

export interface FilterState {
  q: string;
  status: string;
  priority: string;
  type: string;
  phase: string;
  assignee: string;
  label: string;
  sort: string;
  order: string;
  groupBy: string;
}

const EMPTY: FilterState = { q: '', status: '', priority: '', type: '', phase: '', assignee: '', label: '', sort: '', order: 'ASC', groupBy: '' };

interface Props {
  value: FilterState;
  onChange: (f: FilterState) => void;
  labels?: Array<{ uuid: string; name: string; color: string }>;
  projectUuid?: string;
}

export function FilterBar({ value, onChange, labels = [], projectUuid }: Props) {
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const activeFilterCount =
    (value.q !== '' ? 1 : 0) +
    (value.status !== '' ? 1 : 0) +
    (value.priority !== '' ? 1 : 0) +
    (value.type !== '' ? 1 : 0) +
    (value.phase !== '' ? 1 : 0) +
    (value.assignee !== '' ? 1 : 0) +
    (value.label !== '' ? 1 : 0) +
    (value.groupBy !== '' ? 1 : 0);
  const sortActive = value.sort !== '' || value.order !== 'ASC';
  const hasFilters = activeFilterCount > 0 || sortActive;

  // Saved views state
  const [viewsOpen, setViewsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Assignee filter dropdown state (single-select with avatars)
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const assigneeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!assigneeOpen) return;
    function handleClick(e: MouseEvent) {
      if (assigneeRef.current && !assigneeRef.current.contains(e.target as Node)) {
        setAssigneeOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [assigneeOpen]);
  const selectedAssignee = users.find((u) => u.uuid === value.assignee);

  const { data: views } = useViewsForProject(projectUuid);
  const createView = useCreateView();
  const deleteView = useDeleteView();

  // Close dropdown on outside click
  useEffect(() => {
    if (!viewsOpen) return;
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setViewsOpen(false);
        setSaving(false);
        setViewName('');
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [viewsOpen]);

  function applyView(filtersJson: string) {
    try {
      const parsed = JSON.parse(filtersJson) as FilterState;
      onChange({ ...EMPTY, ...parsed });
    } catch {
      // ignore invalid JSON
    }
    setViewsOpen(false);
  }

  function handleSaveView() {
    if (!viewName.trim() || !projectUuid) return;
    createView.mutate(
      { projectUuid, name: viewName.trim(), filters: JSON.stringify(value) },
      {
        onSuccess: () => {
          setViewName('');
          setSaving(false);
        },
      },
    );
  }

  function handleDeleteView(uuid: string) {
    deleteView.mutate(uuid);
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
      {/* Saved Views dropdown */}
      {projectUuid && (
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => { setViewsOpen(!viewsOpen); setSaving(false); setViewName(''); }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
            title="Saved views"
          >
            <Bookmark size={14} />
            Views
          </button>

          {viewsOpen && (
            <div className="absolute left-0 top-full z-50 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
              <div className="max-h-60 overflow-y-auto p-1">
                {(!views || views.length === 0) && !saving && (
                  <div className="px-3 py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                    No saved views yet
                  </div>
                )}
                {views?.map((v) => (
                  <div
                    key={v.uuid}
                    className="group flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer"
                  >
                    <button
                      className="flex flex-1 items-center gap-2 text-left"
                      onClick={() => applyView(v.filters)}
                    >
                      {v.icon ? (
                        <span className="text-xs">{v.icon}</span>
                      ) : (
                        <Bookmark size={12} className="shrink-0 text-slate-400" style={v.color ? { color: v.color } : undefined} />
                      )}
                      <span className="truncate text-slate-700 dark:text-slate-300">{v.name}</span>
                      {v.isDefault && (
                        <span className="ml-auto shrink-0 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-medium text-brand-600 dark:bg-brand-900/30 dark:text-brand-400">
                          default
                        </span>
                      )}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteView(v.uuid); }}
                      className="shrink-0 rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 dark:hover:bg-red-900/30"
                      title="Delete view"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 p-2 dark:border-slate-700">
                {saving ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      placeholder="View name…"
                      value={viewName}
                      onChange={(e) => setViewName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleSaveView(); if (e.key === 'Escape') { setSaving(false); setViewName(''); } }}
                      className="h-7 flex-1 text-xs"
                      autoFocus
                    />
                    <button
                      onClick={handleSaveView}
                      disabled={!viewName.trim() || createView.isPending}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-brand-600 px-2 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                      <Save size={12} />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setSaving(true)}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-700/50"
                  >
                    <Plus size={12} /> Save current view
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          data-search-input
          placeholder="Search tasks…"
          value={value.q}
          onChange={(e) => onChange({ ...value, q: e.target.value })}
          className="pl-9 h-8 text-xs"
        />
      </div>

      <Select value={value.status} onChange={(e) => onChange({ ...value, status: e.target.value })} className="h-8 w-full sm:w-32 text-xs">
        <option value="">All statuses</option>
        <option value="TODO">To Do</option>
        <option value="ACTIVE">Active</option>
        <option value="DONE">Done</option>
        <option value="CANCELLED">Cancelled</option>
      </Select>

      {/* Kept as native <Select> styled like PriorityChip so the filter can include an "Any" state that PriorityChip doesn't support. */}
      <label className="relative inline-flex h-8 w-full items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 sm:w-32">
        <Flag size={12} className={value.priority ? priorityIconColor(value.priority) : 'text-slate-400'} />
        <span className="truncate font-medium">
          {value.priority ? value.priority.charAt(0) + value.priority.slice(1).toLowerCase() : 'Any priority'}
        </span>
        <ChevronDown size={12} className="ml-auto shrink-0 text-slate-400" />
        <Select
          value={value.priority}
          onChange={(e) => onChange({ ...value, priority: e.target.value })}
          aria-label="Priority filter"
          className="absolute inset-0 cursor-pointer border-0 bg-transparent opacity-0"
        >
          <option value="">Any priority</option>
          <option value="URGENT">Urgent</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
          <option value="NONE">None</option>
        </Select>
      </label>

      <Select value={value.type} onChange={(e) => onChange({ ...value, type: e.target.value })} className="h-8 w-full sm:w-24 text-xs">
        <option value="">All types</option>
        <option value="TASK">Task</option>
        <option value="BUG">Bug</option>
        <option value="EPIC">Epic</option>
      </Select>

      <Select value={value.phase} onChange={(e) => onChange({ ...value, phase: e.target.value })} className="h-8 w-full sm:w-28 text-xs">
        <option value="">All phases</option>
        <option value="DESIGN">Design</option>
        <option value="DEVELOPMENT">Development</option>
        <option value="DEMO">Demo</option>
        <option value="DONE">Done</option>
      </Select>

      {/* Single-select assignee filter rendered as a custom dropdown so options can show avatars (native <option> can't embed components). */}
      <div className="relative w-full sm:w-40" ref={assigneeRef}>
        <button
          type="button"
          onClick={() => setAssigneeOpen((v) => !v)}
          aria-label="Assignee filter"
          className="inline-flex h-8 w-full items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {selectedAssignee ? (
            <>
              <Avatar
                name={`${selectedAssignee.firstName} ${selectedAssignee.lastName}`}
                src={selectedAssignee.avatarUrl}
                size="sm"
                className="h-5 w-5 text-[9px]"
              />
              <span className="truncate font-medium">
                {selectedAssignee.firstName} {selectedAssignee.lastName}
              </span>
            </>
          ) : (
            <span className="truncate text-slate-500 dark:text-slate-400">All assignees</span>
          )}
          <ChevronDown size={12} className="ml-auto shrink-0 text-slate-400" />
        </button>
        {assigneeOpen && (
          <div className="absolute left-0 top-full z-40 mt-1 w-56 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
            <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
              <li>
                <button
                  type="button"
                  onClick={() => { onChange({ ...value, assignee: '' }); setAssigneeOpen(false); }}
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/60"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 dark:border-slate-600">
                    <X size={10} />
                  </span>
                  <span className="font-medium">All assignees</span>
                </button>
              </li>
              {users.map((u) => (
                <li key={u.uuid}>
                  <button
                    type="button"
                    onClick={() => { onChange({ ...value, assignee: u.uuid }); setAssigneeOpen(false); }}
                    aria-selected={value.assignee === u.uuid}
                    className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700/60"
                  >
                    <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} size="sm" />
                    <span className="truncate text-slate-900 dark:text-white">
                      {u.firstName} {u.lastName}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {labels.length > 0 && (
        <Select value={value.label} onChange={(e) => onChange({ ...value, label: e.target.value })} className="h-8 w-full sm:w-28 text-xs">
          <option value="">All tags</option>
          {labels.map((l) => (
            <option key={l.uuid} value={l.uuid}>{l.name}</option>
          ))}
        </Select>
      )}

      <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-600" />

      <Select value={value.sort} onChange={(e) => onChange({ ...value, sort: e.target.value })} className="h-8 w-full sm:w-32 text-xs">
        <option value="">Sort: Position</option>
        <option value="title">Title</option>
        <option value="priority">Priority</option>
        <option value="overallStatus">Status</option>
        <option value="dueDate">Due Date</option>
        <option value="estimatedTotalMinutes">Estimate</option>
        <option value="createdAt">Created</option>
      </Select>

      <button
        onClick={() => onChange({ ...value, order: value.order === 'ASC' ? 'DESC' : 'ASC' })}
        data-cy="filter-sort-order"
        data-active={sortActive}
        aria-pressed={sortActive}
        className={
          sortActive
            ? 'inline-flex h-8 w-8 items-center justify-center rounded-md border border-brand-400 bg-brand-500/10 text-brand-600 dark:border-brand-500 dark:text-brand-400'
            : 'inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
        }
        title={`Sort ${value.order === 'ASC' ? 'ascending' : 'descending'}${sortActive ? ' (active)' : ''}`}
      >
        {value.order === 'ASC' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
      </button>

      <Select value={value.groupBy} onChange={(e) => onChange({ ...value, groupBy: e.target.value })} className="h-8 w-full sm:w-32 text-xs">
        <option value="">Group: None</option>
        <option value="overallStatus">Status</option>
        <option value="priority">Priority</option>
        <option value="type">Type</option>
        <option value="assignee">Assignee</option>
      </Select>

      {hasFilters && (
        <div className="flex items-center gap-1.5">
          {activeFilterCount > 0 && (
            <span
              data-cy="filter-active-count"
              className="inline-flex h-5 shrink-0 items-center justify-center rounded-full bg-brand-500/10 px-2 text-[11px] font-semibold text-brand-600 dark:bg-brand-400/10 dark:text-brand-400"
              aria-label={`${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}`}
            >
              {activeFilterCount}
            </span>
          )}
          <button
            onClick={() => onChange(EMPTY)}
            data-cy="filter-clear"
            className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
          >
            <X size={12} /> Clear
          </button>
        </div>
      )}
    </div>
  );
}

export function useFilterState(): [FilterState, (f: FilterState) => void] {
  const [state, setState] = useState<FilterState>(EMPTY);
  return [state, setState];
}
