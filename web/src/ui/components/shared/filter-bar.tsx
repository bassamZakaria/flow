import { useEffect, useRef, useState } from 'react';
import { Input, Select } from '@/ui/primitives/input';
import { ArrowDown, ArrowUp, ChevronDown, Flag, Search, UserCircle2, X } from 'lucide-react';
import { useUsers } from '@/core/hooks/use-users';
import { useAuth } from '@/core/hooks/use-auth';
import { priorityIconColor } from '@/ui/components/shared/form-fields';
import { Avatar } from '@/ui/components/shared/avatar';
import type { GroupBy, SortOrder, ViewConfig, ViewFilters } from '@/core/types/view';

interface Props {
  config: ViewConfig;
  onChange: (next: ViewConfig) => void;
}

export function FilterBar({ config, onChange }: Props) {
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];
  const { user: currentUser } = useAuth();

  const f = config.filters;
  const setFilters = (patch: Partial<ViewFilters>) => onChange({ ...config, filters: { ...f, ...patch } });
  const setSortField = (field: string) => onChange({ ...config, sort: { ...config.sort, field } });
  const setSortOrder = (order: SortOrder) => onChange({ ...config, sort: { ...config.sort, order } });
  const setGroupBy = (groupBy: GroupBy) => onChange({ ...config, groupBy });

  const activeFilterCount =
    (f.q ? 1 : 0) + (f.status ? 1 : 0) + (f.priority ? 1 : 0) +
    (f.type ? 1 : 0) + (f.phase ? 1 : 0) + (f.assignee ? 1 : 0) +
    (f.meMode ? 1 : 0) + (config.groupBy ? 1 : 0);
  const sortActive = !!config.sort.field || config.sort.order !== 'ASC';
  const hasFilters = activeFilterCount > 0 || sortActive;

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
  const selectedAssignee = users.find((u) => u.uuid === f.assignee);

  function clearAll() {
    onChange({
      ...config,
      filters: {},
      sort: { field: '', order: 'ASC' },
      groupBy: '',
    });
  }

  function toggleMeMode() {
    if (!currentUser) return;
    setFilters({
      meMode: !f.meMode,
      assignee: !f.meMode ? currentUser.uuid : '',
    });
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
      <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input
          data-search-input
          placeholder="Search tasks…"
          value={f.q ?? ''}
          onChange={(e) => setFilters({ q: e.target.value })}
          className="pl-9 h-8 text-xs"
        />
      </div>

      <button
        type="button"
        onClick={toggleMeMode}
        aria-pressed={!!f.meMode}
        className={
          f.meMode
            ? 'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-brand-500/10 px-2.5 text-xs font-medium text-brand-600 ring-1 ring-inset ring-brand-400 dark:text-brand-400'
            : 'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-50 px-2.5 text-xs font-medium text-slate-600 shadow-[inset_0_0_0_1px_rgb(226_232_240)] hover:bg-white dark:bg-slate-800/60 dark:text-slate-400 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)] dark:hover:bg-slate-800'
        }
        title="Me mode"
      >
        <UserCircle2 size={12} /> Me
      </button>

      <Select value={f.status ?? ''} onChange={(e) => setFilters({ status: e.target.value })} className="h-8 w-full sm:w-32 text-xs">
        <option value="">All statuses</option>
        <option value="TODO">To Do</option>
        <option value="ACTIVE">Active</option>
        <option value="DONE">Done</option>
        <option value="CANCELLED">Cancelled</option>
      </Select>

      <label className="relative inline-flex h-8 w-full items-center gap-1.5 rounded-md bg-slate-50 px-2 text-xs text-slate-700 shadow-[inset_0_0_0_1px_rgb(226_232_240)] dark:bg-slate-800/60 dark:text-slate-200 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)] sm:w-32">
        <Flag size={12} className={f.priority ? priorityIconColor(f.priority) : 'text-slate-400'} />
        <span className="truncate font-medium">
          {f.priority ? f.priority.charAt(0) + f.priority.slice(1).toLowerCase() : 'Any priority'}
        </span>
        <ChevronDown size={12} className="ml-auto shrink-0 text-slate-400" />
        <Select
          value={f.priority ?? ''}
          onChange={(e) => setFilters({ priority: e.target.value })}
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

      <Select value={f.type ?? ''} onChange={(e) => setFilters({ type: e.target.value })} className="h-8 w-full sm:w-24 text-xs">
        <option value="">All types</option>
        <option value="TASK">Task</option>
        <option value="BUG">Bug</option>
        <option value="EPIC">Epic</option>
      </Select>

      <Select value={f.phase ?? ''} onChange={(e) => setFilters({ phase: e.target.value })} className="h-8 w-full sm:w-28 text-xs">
        <option value="">All phases</option>
        <option value="DESIGN">Design</option>
        <option value="DEVELOPMENT">Development</option>
        <option value="DEMO">Demo</option>
        <option value="DONE">Done</option>
      </Select>

      <div className="relative w-full sm:w-40" ref={assigneeRef}>
        <button
          type="button"
          onClick={() => setAssigneeOpen((v) => !v)}
          aria-label="Assignee filter"
          className="inline-flex h-8 w-full items-center gap-1.5 rounded-md bg-slate-50 px-2 text-xs text-slate-700 shadow-[inset_0_0_0_1px_rgb(226_232_240)] transition-colors hover:bg-white dark:bg-slate-800/60 dark:text-slate-200 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)] dark:hover:bg-slate-800"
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
                  onClick={() => { setFilters({ assignee: '', meMode: false }); setAssigneeOpen(false); }}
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
                    onClick={() => { setFilters({ assignee: u.uuid, meMode: u.uuid === currentUser?.uuid }); setAssigneeOpen(false); }}
                    aria-selected={f.assignee === u.uuid}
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

      <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-600" />

      <Select value={config.sort.field} onChange={(e) => setSortField(e.target.value)} className="h-8 w-full sm:w-32 text-xs">
        <option value="">Sort: Position</option>
        <option value="title">Title</option>
        <option value="priority">Priority</option>
        <option value="overallStatus">Status</option>
        <option value="dueDate">Due Date</option>
        <option value="estimatedTotalMinutes">Estimate</option>
        <option value="createdAt">Created</option>
      </Select>

      <button
        onClick={() => setSortOrder(config.sort.order === 'ASC' ? 'DESC' : 'ASC')}
        data-cy="filter-sort-order"
        data-active={sortActive}
        aria-pressed={sortActive}
        className={
          sortActive
            ? 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-500/10 text-brand-600 ring-1 ring-inset ring-brand-400 dark:text-brand-400'
            : 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-50 text-slate-500 shadow-[inset_0_0_0_1px_rgb(226_232_240)] hover:bg-white hover:text-slate-700 dark:bg-slate-800/60 dark:text-slate-400 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)] dark:hover:bg-slate-800 dark:hover:text-slate-200'
        }
        title={`Sort ${config.sort.order === 'ASC' ? 'ascending' : 'descending'}${sortActive ? ' (active)' : ''}`}
      >
        {config.sort.order === 'ASC' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
      </button>

      <Select value={config.groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} className="h-8 w-full sm:w-32 text-xs">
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
              className="inline-flex h-5 shrink-0 items-center justify-center rounded-full bg-brand-500/10 px-2 text-xs font-semibold text-brand-600 dark:bg-brand-400/10 dark:text-brand-400"
              aria-label={`${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}`}
            >
              {activeFilterCount}
            </span>
          )}
          <button
            onClick={clearAll}
            data-cy="filter-clear"
            className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-red-400"
          >
            <X size={12} /> Clear
          </button>
        </div>
      )}
    </div>
  );
}
