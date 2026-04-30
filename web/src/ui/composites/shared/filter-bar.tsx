import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CheckCircle2, Flag, Layers, Tag } from 'lucide-react';
import { Icon } from '@/ui/atoms';
import { Input, Avatar } from '@/ui/primitives';
import { useUsers } from '@/core/hooks/use-users';
import { useAuth } from '@/core/hooks/use-auth';
import { priorityIconColor } from '@/ui/composites/shared/form-fields';
import type { GroupBy, SortOrder, ViewConfig, ViewFilters } from '@/core/types/view';

interface Props {
  config: ViewConfig;
  onChange: (next: ViewConfig) => void;
}

type FilterFieldKey = 'status' | 'priority' | 'type' | 'phase';

const STATUS_OPTIONS = [
  { value: 'TODO', label: 'To Do' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DONE', label: 'Done' },
  { value: 'CANCELLED', label: 'Cancelled' },
];
const PRIORITY_OPTIONS = [
  { value: 'URGENT', label: 'Urgent' },
  { value: 'HIGH', label: 'High' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'LOW', label: 'Low' },
  { value: 'NONE', label: 'None' },
];
const TYPE_OPTIONS = [
  { value: 'TASK', label: 'Task' },
  { value: 'BUG', label: 'Bug' },
  { value: 'EPIC', label: 'Epic' },
];
const PHASE_OPTIONS = [
  { value: 'DESIGN', label: 'Design' },
  { value: 'DEVELOPMENT', label: 'Development' },
  { value: 'DEMO', label: 'Demo' },
  { value: 'DONE', label: 'Done' },
];

type FieldMeta = {
  label: string;
  icon: typeof Flag;
  options: { value: string; label: string }[];
};
const FIELD_OPTIONS: Record<FilterFieldKey, FieldMeta> = {
  status: { label: 'Status', icon: CheckCircle2, options: STATUS_OPTIONS },
  priority: { label: 'Priority', icon: Flag, options: PRIORITY_OPTIONS },
  type: { label: 'Type', icon: Tag, options: TYPE_OPTIONS },
  phase: { label: 'Phase', icon: Layers, options: PHASE_OPTIONS },
};

const SORT_FIELDS = [
  { value: '', label: 'Position' },
  { value: 'title', label: 'Title' },
  { value: 'priority', label: 'Priority' },
  { value: 'overallStatus', label: 'Status' },
  { value: 'dueDate', label: 'Due Date' },
  { value: 'estimatedTotalMinutes', label: 'Estimate' },
  { value: 'createdAt', label: 'Created' },
];
const GROUP_FIELDS: { value: GroupBy; label: string }[] = [
  { value: '', label: 'None' },
  { value: 'overallStatus', label: 'Status' },
  { value: 'priority', label: 'Priority' },
  { value: 'type', label: 'Type' },
  { value: 'assignee', label: 'Assignee' },
];

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onDocMouseDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

const toolbarBtnBase =
  'inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium transition-colors';
const toolbarBtnIdle =
  'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700/60';
const toolbarBtnActive =
  'bg-brand-500/10 text-brand-700 hover:bg-brand-500/15 dark:bg-brand-400/10 dark:text-brand-300';

export function FilterBar({ config, onChange }: Props) {
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];
  const { user: currentUser } = useAuth();

  const f = config.filters;
  const setFilters = (patch: Partial<ViewFilters>) =>
    onChange({ ...config, filters: { ...f, ...patch } });
  const setSortField = (field: string) =>
    onChange({ ...config, sort: { ...config.sort, field } });
  const setSortOrder = (order: SortOrder) =>
    onChange({ ...config, sort: { ...config.sort, order } });
  const setGroupBy = (groupBy: GroupBy) => onChange({ ...config, groupBy });

  const activeFilterCount =
    (f.status ? 1 : 0) +
    (f.priority ? 1 : 0) +
    (f.type ? 1 : 0) +
    (f.phase ? 1 : 0) +
    (f.assignee ? 1 : 0) +
    (f.meMode ? 1 : 0);
  const sortActive = !!config.sort.field || config.sort.order !== 'ASC';
  const searchActive = !!f.q;
  const hasAnyActive =
    activeFilterCount > 0 || sortActive || searchActive || !!config.groupBy;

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

  const selectedAssignee = users.find((u) => u.uuid === f.assignee);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-700">
        <SearchControl value={f.q ?? ''} onChange={(q) => setFilters({ q })} />

        <AssigneeControl
          users={users}
          selected={selectedAssignee}
          meMode={!!f.meMode}
          currentUserId={currentUser?.uuid}
          onSelect={(uuid) =>
            setFilters({ assignee: uuid, meMode: uuid === currentUser?.uuid })
          }
          onToggleMe={toggleMeMode}
          onClear={() => setFilters({ assignee: '', meMode: false })}
        />

        <AddFilterControl filters={f} onChange={setFilters} />

        <GroupByControl value={config.groupBy} onChange={setGroupBy} />

        <SortControl
          field={config.sort.field}
          order={config.sort.order}
          onFieldChange={setSortField}
          onOrderChange={setSortOrder}
          active={sortActive}
        />

        {hasAnyActive && (
          <button
            onClick={clearAll}
            data-cy="filter-clear"
            className="ml-auto inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-700/60 dark:hover:text-red-400"
          >
            <Icon name="X" size={12} /> Clear all
          </button>
        )}
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            data-cy="filter-active-count"
            className="inline-flex h-5 shrink-0 items-center justify-center rounded-full bg-brand-500/10 px-2 text-[10px] font-semibold text-brand-700 dark:bg-brand-400/10 dark:text-brand-300"
            aria-label={`${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}`}
          >
            {activeFilterCount}
          </span>
          {f.status && (
            <FilterChip
              icon={<Icon name="CheckCircle2" size={11} />}
              label="Status"
              value={labelFor('status', f.status)}
              onRemove={() => setFilters({ status: '' })}
            />
          )}
          {f.priority && (
            <FilterChip
              icon={<Icon name="Flag" size={11} className={priorityIconColor(f.priority)} />}
              label="Priority"
              value={labelFor('priority', f.priority)}
              onRemove={() => setFilters({ priority: '' })}
            />
          )}
          {f.type && (
            <FilterChip
              icon={<Icon name="Tag" size={11} />}
              label="Type"
              value={labelFor('type', f.type)}
              onRemove={() => setFilters({ type: '' })}
            />
          )}
          {f.phase && (
            <FilterChip
              icon={<Icon name="Layers" size={11} />}
              label="Phase"
              value={labelFor('phase', f.phase)}
              onRemove={() => setFilters({ phase: '' })}
            />
          )}
          {f.assignee && selectedAssignee && (
            <FilterChip
              icon={<Icon name="Circle" size={11} />}
              label="Assignee"
              value={`${selectedAssignee.firstName} ${selectedAssignee.lastName}`}
              onRemove={() => setFilters({ assignee: '', meMode: false })}
            />
          )}
          {f.meMode && !f.assignee && (
            <FilterChip
              icon={<Icon name="UserCircle2" size={11} />}
              label="Assigned"
              value="Me"
              onRemove={() => setFilters({ meMode: false })}
            />
          )}
        </div>
      )}
    </div>
  );
}

function labelFor(field: FilterFieldKey, value: string) {
  return FIELD_OPTIONS[field].options.find((o) => o.value === value)?.label ?? value;
}

// ---- Search: icon collapses to input; expands on click or when value set ----

function SearchControl({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [expanded, setExpanded] = useState(!!value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (value) setExpanded(true);
  }, [value]);

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => {
          setExpanded(true);
          queueMicrotask(() => inputRef.current?.focus());
        }}
        className={`${toolbarBtnBase} ${toolbarBtnIdle}`}
        aria-label="Search"
      >
        <Icon name="Search" size={12} /> Search
      </button>
    );
  }

  return (
    <div className="relative h-7 w-44 shrink-0">
      <Icon name="Search" size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
      <Input
        ref={inputRef}
        data-search-input
        autoFocus
        placeholder="Search tasks…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (!value) setExpanded(false);
        }}
        className="h-7 pl-7 pr-7 text-xs"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700"
          aria-label="Clear search"
        >
          <Icon name="X" size={11} />
        </button>
      )}
    </div>
  );
}

// ---- Assignee: avatar-stack trigger, popover list ---------------------------

type UserItem = {
  uuid: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
};

function AssigneeControl({
  users,
  selected,
  meMode,
  currentUserId,
  onSelect,
  onToggleMe,
  onClear,
}: {
  users: UserItem[];
  selected: UserItem | undefined;
  meMode: boolean;
  currentUserId: string | undefined;
  onSelect: (uuid: string) => void;
  onToggleMe: () => void;
  onClear: () => void;
}) {
  const { open, setOpen, ref } = usePopover();
  const preview = users.slice(0, 3);
  const active = !!selected || meMode;
  const meLabel = meMode && !selected ? 'Me' : null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Assignee filter"
        aria-pressed={active}
        className={`${toolbarBtnBase} ${active ? toolbarBtnActive : toolbarBtnIdle}`}
      >
        {selected ? (
          <>
            <Avatar
              name={`${selected.firstName} ${selected.lastName}`}
              src={selected.avatarUrl}
              size="sm"
              className="h-4 w-4 text-[8px]"
            />
            <span className="max-w-[8rem] truncate">
              {selected.firstName} {selected.lastName}
            </span>
          </>
        ) : meLabel ? (
          <>
            <Icon name="UserCircle2" size={12} />
            <span>{meLabel}</span>
          </>
        ) : (
          <>
            {preview.length > 0 ? (
              <span className="flex -space-x-1">
                {preview.map((u) => (
                  <Avatar
                    key={u.uuid}
                    name={`${u.firstName} ${u.lastName}`}
                    src={u.avatarUrl}
                    size="sm"
                    className="h-4 w-4 text-[8px] ring-1 ring-white dark:ring-slate-900"
                  />
                ))}
              </span>
            ) : (
              <Icon name="Users" size={12} />
            )}
            Assignee
          </>
        )}
        <Icon name="ChevronDown" size={11} className="text-slate-400 dark:text-slate-500" />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-40 mt-1 w-56 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            <li>
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/60"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 dark:border-slate-600">
                  <Icon name="X" size={10} />
                </span>
                <span className="font-medium">All assignees</span>
              </button>
            </li>
            {currentUserId && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onToggleMe();
                    setOpen(false);
                  }}
                  aria-selected={meMode}
                  className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700/60 ${
                    meMode
                      ? 'text-brand-700 dark:text-brand-300'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-500/10 text-brand-600 dark:bg-brand-400/10 dark:text-brand-300">
                    <Icon name="UserCircle2" size={12} />
                  </span>
                  <span className="font-medium">Me</span>
                  {meMode && <Icon name="CheckCircle2" size={12} className="ml-auto" />}
                </button>
              </li>
            )}
            {users.map((u) => (
              <li key={u.uuid}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(u.uuid);
                    setOpen(false);
                  }}
                  aria-selected={selected?.uuid === u.uuid}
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
  );
}

// ---- Add filter: two-step popover (field → value) ---------------------------

function AddFilterControl({
  filters,
  onChange,
}: {
  filters: ViewFilters;
  onChange: (patch: Partial<ViewFilters>) => void;
}) {
  const { open, setOpen, ref } = usePopover();
  const [field, setField] = useState<FilterFieldKey | null>(null);

  useEffect(() => {
    if (!open) setField(null);
  }, [open]);

  const availableFields = (Object.keys(FIELD_OPTIONS) as FilterFieldKey[]).filter(
    (k) => !filters[k],
  );

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`${toolbarBtnBase} ${toolbarBtnIdle}`}
        aria-label="Add filter"
      >
        <Icon name="Filter" size={12} /> Filter
      </button>
      {open && (
        <div className="absolute left-0 top-full z-40 mt-1 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          {field === null ? (
            <>
              <div className="border-b border-slate-100 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Filter by
              </div>
              <ul className="py-1">
                {availableFields.length === 0 && (
                  <li className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-400">
                    All fields are already filtered.
                  </li>
                )}
                {availableFields.map((k) => {
                  const Icon = FIELD_OPTIONS[k].icon;
                  return (
                    <li key={k}>
                      <button
                        type="button"
                        onClick={() => setField(k)}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700/60"
                      >
                        <Icon size={12} className="text-slate-400 dark:text-slate-500" />
                        <span className="text-slate-900 dark:text-white">
                          {FIELD_OPTIONS[k].label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setField(null)}
                className="flex w-full items-center gap-1.5 border-b border-slate-100 px-2.5 py-1.5 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-700/60"
              >
                ← {FIELD_OPTIONS[field].label}
              </button>
              <ul className="max-h-64 overflow-y-auto py-1">
                {FIELD_OPTIONS[field].options.map((o) => (
                  <li key={o.value}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange({ [field]: o.value } as Partial<ViewFilters>);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700/60"
                    >
                      {field === 'priority' ? (
                        <Icon name="Flag" size={12} className={priorityIconColor(o.value)} />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" />
                      )}
                      <span className="text-slate-900 dark:text-white">{o.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---- Group by popover -------------------------------------------------------

function GroupByControl({
  value,
  onChange,
}: {
  value: GroupBy;
  onChange: (v: GroupBy) => void;
}) {
  const { open, setOpen, ref } = usePopover();
  const current = GROUP_FIELDS.find((g) => g.value === value) ?? GROUP_FIELDS[0];
  const active = !!value;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`${toolbarBtnBase} ${active ? toolbarBtnActive : toolbarBtnIdle}`}
        aria-pressed={active}
      >
        <Icon name="Group" size={12} /> {active ? `Group: ${current.label}` : 'Group'}
        <Icon name="ChevronDown" size={11} className="text-slate-400 dark:text-slate-500" />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-40 mt-1 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <ul className="py-1">
            {GROUP_FIELDS.map((g) => (
              <li key={g.value || 'none'}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(g.value);
                    setOpen(false);
                  }}
                  aria-selected={value === g.value}
                  className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700/60 ${
                    value === g.value
                      ? 'text-brand-700 dark:text-brand-300'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  <span>{g.label}</span>
                  {value === g.value && <Icon name="CheckCircle2" size={12} />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---- Sort popover -----------------------------------------------------------

function SortControl({
  field,
  order,
  onFieldChange,
  onOrderChange,
  active,
}: {
  field: string;
  order: SortOrder;
  onFieldChange: (f: string) => void;
  onOrderChange: (o: SortOrder) => void;
  active: boolean;
}) {
  const { open, setOpen, ref } = usePopover();
  const current = SORT_FIELDS.find((s) => s.value === field) ?? SORT_FIELDS[0];

  return (
    <div className="relative" ref={ref}>
      <div className={`inline-flex h-7 shrink-0 items-stretch overflow-hidden rounded-md ${active ? 'bg-brand-500/10 dark:bg-brand-400/10' : ''}`}>
        <button
          type="button"
          data-active={active}
          onClick={() => setOpen((v) => !v)}
          className={`${toolbarBtnBase} !rounded-none ${active ? toolbarBtnActive + ' hover:bg-brand-500/15' : toolbarBtnIdle}`}
          aria-pressed={active}
          aria-label="Sort"
        >
          <Icon name="ArrowUpDown" size={12} />
          {active ? `Sort: ${current.label}` : 'Sort'}
          <Icon name="ChevronDown" size={11} className="text-slate-400 dark:text-slate-500" />
        </button>
        {active && (
          <button
            type="button"
            data-cy="filter-sort-order"
            onClick={() => onOrderChange(order === 'ASC' ? 'DESC' : 'ASC')}
            aria-label={`Toggle sort direction (currently ${order === 'ASC' ? 'ascending' : 'descending'})`}
            title={order === 'ASC' ? 'Sorting ascending — click for descending' : 'Sorting descending — click for ascending'}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center border-l border-brand-500/20 text-brand-700 transition-colors hover:bg-brand-500/15 dark:border-brand-400/20 dark:text-brand-300"
          >
            {order === 'ASC' ? <Icon name="ArrowUp" size={12} /> : <Icon name="ArrowDown" size={12} />}
          </button>
        )}
      </div>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1 w-52 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <ul className="py-1">
            {SORT_FIELDS.map((s) => (
              <li key={s.value || 'position'}>
                <button
                  type="button"
                  onClick={() => {
                    onFieldChange(s.value);
                    setOpen(false);
                  }}
                  aria-selected={field === s.value}
                  className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700/60 ${
                    field === s.value
                      ? 'text-brand-700 dark:text-brand-300'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  <span>{s.label}</span>
                  {field === s.value && <Icon name="CheckCircle2" size={12} />}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-1 border-t border-slate-100 p-1 dark:border-slate-700">
            <button
              type="button"
              onClick={() => onOrderChange('ASC')}
              className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-xs ${
                order === 'ASC'
                  ? 'bg-brand-500/10 text-brand-700 dark:bg-brand-400/10 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700/60'
              }`}
            >
              <Icon name="ArrowUp" size={11} /> Ascending
            </button>
            <button
              type="button"
              onClick={() => onOrderChange('DESC')}
              className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-xs ${
                order === 'DESC'
                  ? 'bg-brand-500/10 text-brand-700 dark:bg-brand-400/10 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700/60'
              }`}
            >
              <Icon name="ArrowDown" size={11} /> Descending
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Chip -------------------------------------------------------------------

function FilterChip({
  icon,
  label,
  value,
  onRemove,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-slate-100 pl-2 pr-1 text-xs text-slate-700 dark:bg-slate-700/60 dark:text-slate-200">
      <span className="text-slate-500 dark:text-slate-400">{icon}</span>
      <span className="font-medium text-slate-500 dark:text-slate-400">{label}:</span>
      <span className="max-w-[10rem] truncate">{value}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label} filter`}
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-600 dark:hover:text-white"
      >
        <Icon name="X" size={10} />
      </button>
    </span>
  );
}
