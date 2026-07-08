import { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { useProject } from '@/core/hooks/use-projects';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useRecents } from '@/core/hooks/use-recents';
import { useDebounce } from '@/core/hooks/use-debounce';
import { useActiveView, useCreateView, useUpdateView, useViewsForProject } from '@/core/hooks/use-views';
const TaskDetailPanel = lazy(() => import('@/ui/composites/task/task-detail-panel').then(m => ({ default: m.TaskDetailPanel })));
import { CreateTaskDialog } from '@/ui/composites/task/create-task-dialog';
import { Dialog, Button, EmptyState, SkeletonCalendar } from '@/ui/primitives';
import { exportTasksAsCsv } from '@/core/utils/csv-export';
import { FilterBar } from '@/ui/composites/shared/filter-bar';
import { TaskTypeIcon } from '@/ui/composites/shared/task-type-icon';
import { ViewTabBar } from '@/ui/composites/views/view-tab-bar';
import { ProjectViewSwitcher } from '@/ui/composites/shared/project-view-switcher';
import { ViewChangesBanner } from '@/ui/composites/views/view-changes-banner';
import { Task } from '@/core/types/domain';
import { EMPTY_VIEW_CONFIG, type ViewConfig } from '@/core/types/view';
import { PageHeader } from '@/ui/layouts/page-header';
import { ProjectActionsMenu } from '@/ui/composites/project/project-actions-menu';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function priorityDotColor(priority: string): string {
  switch (priority) {
    case 'URGENT':
      return 'bg-red-500';
    case 'HIGH':
      return 'bg-orange-500';
    case 'MEDIUM':
      return 'bg-yellow-500';
    case 'LOW':
      return 'bg-blue-500';
    default:
      return 'bg-slate-400';
  }
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface CalendarDay {
  date: Date;
  dateKey: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

function buildCalendarGrid(year: number, month: number): CalendarDay[] {
  const today = new Date();
  const todayKey = toDateKey(today);

  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);

  // Start from the Sunday of the week that contains the 1st
  const startDate = new Date(firstOfMonth);
  startDate.setDate(startDate.getDate() - startDate.getDay());

  // End on the Saturday of the week that contains the last day
  const endDate = new Date(lastOfMonth);
  endDate.setDate(endDate.getDate() + (6 - endDate.getDay()));

  const days: CalendarDay[] = [];
  const cursor = new Date(startDate);

  while (cursor <= endDate) {
    const dateKey = toDateKey(cursor);
    const dayOfWeek = cursor.getDay();
    days.push({
      date: new Date(cursor),
      dateKey,
      isCurrentMonth: cursor.getMonth() === month,
      isToday: dateKey === todayKey,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return days;
}

function groupTasksByDate(tasks: Task[]): Map<string, Task[]> {
  const map = new Map<string, Task[]>();
  for (const task of tasks) {
    if (!task.dueDate) continue;
    const key = task.dueDate.slice(0, 10);
    const list = map.get(key);
    if (list) {
      list.push(task);
    } else {
      map.set(key, [task]);
    }
  }
  return map;
}

function getUndatedTasks(tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.dueDate);
}

function buildWeekStart(year: number, month: number, day: number): Date {
  const d = new Date(year, month, day);
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0, 0, 0, 0);
  return d;
}

function buildWeekDays(weekStart: Date): CalendarDay[] {
  const today = new Date();
  const todayKey = toDateKey(today);
  const days: CalendarDay[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const dateKey = toDateKey(d);
    const dayOfWeek = d.getDay();
    days.push({
      date: new Date(d),
      dateKey,
      isCurrentMonth: true,
      isToday: dateKey === todayKey,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    });
  }
  return days;
}

type CalendarViewMode = 'month' | 'week' | 'day';

const MAX_VISIBLE_TASKS = 3;
const MAX_VISIBLE_TASKS_MOBILE = 2;

export function CalendarPage() {
  const { projectUuid, viewUuid } = useParams();
  const navigate = useNavigate();
  const { data: allViews } = useViewsForProject(projectUuid);
  const { view: activeView, views } = useActiveView(projectUuid, viewUuid);
  const createView = useCreateView();
  const updateView = useUpdateView();

  const [localConfig, setLocalConfig] = useState<ViewConfig>(EMPTY_VIEW_CONFIG);
  useEffect(() => {
    if (activeView) setLocalConfig(activeView.config);
  }, [activeView?.uuid, activeView?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeView && !viewUuid && projectUuid) {
      navigate(`/calendar/${projectUuid}/v/${activeView.uuid}`, { replace: true });
    }
  }, [activeView?.uuid, viewUuid, projectUuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDirty = useMemo(
    () => !!activeView && JSON.stringify(localConfig) !== JSON.stringify(activeView.config),
    [localConfig, activeView?.config],
  );
  const { data: project } = useProject(projectUuid);

  const now = new Date();
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());
  const [currentDay, setCurrentDay] = useState(now.getDate());
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [showUndatedPopover, setShowUndatedPopover] = useState(false);

  // ResizeObserver-driven width (replaces render-time window.innerWidth read)
  const rootRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024,
  );
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const filters = localConfig.filters;
  const debouncedSearch = useDebounce(filters.q ?? '', 300);
  const { data: tasksData, isLoading: tasksLoading } = useTasksForProject(projectUuid, {
    pageSize: 100,
    q: debouncedSearch || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    type: filters.type || undefined,
    phase: filters.phase || undefined,
    assigneeUuid: filters.assignee || undefined,
  });
  const tasks = tasksData?.items ?? [];

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [daySheetKey, setDaySheetKey] = useState<string | null>(null);
  const isMobileView = containerWidth < 640;

  const { addRecent } = useRecents();
  const pagePath = `/calendar/${projectUuid}`;

  useEffect(() => {
    if (project) addRecent(`${project.name} / Calendar`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const calendarDays = useMemo(
    () => buildCalendarGrid(currentYear, currentMonth),
    [currentYear, currentMonth],
  );

  const weekDays = useMemo(
    () => buildWeekDays(buildWeekStart(currentYear, currentMonth, currentDay)),
    [currentYear, currentMonth, currentDay],
  );

  const singleDay = useMemo<CalendarDay>(() => {
    const d = new Date(currentYear, currentMonth, currentDay);
    const todayKey = toDateKey(new Date());
    const dateKey = toDateKey(d);
    const dayOfWeek = d.getDay();
    return {
      date: d,
      dateKey,
      isCurrentMonth: true,
      isToday: dateKey === todayKey,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    };
  }, [currentYear, currentMonth, currentDay]);

  const tasksByDate = useMemo(() => groupTasksByDate(tasks), [tasks]);
  const undatedTasks = useMemo(() => getUndatedTasks(tasks), [tasks]);

  function goToPrevious() {
    if (viewMode === 'month') {
      if (currentMonth === 0) {
        setCurrentMonth(11);
        setCurrentYear((y) => y - 1);
      } else {
        setCurrentMonth((m) => m - 1);
      }
    } else if (viewMode === 'week') {
      const d = new Date(currentYear, currentMonth, currentDay);
      d.setDate(d.getDate() - 7);
      setCurrentYear(d.getFullYear());
      setCurrentMonth(d.getMonth());
      setCurrentDay(d.getDate());
    } else {
      const d = new Date(currentYear, currentMonth, currentDay);
      d.setDate(d.getDate() - 1);
      setCurrentYear(d.getFullYear());
      setCurrentMonth(d.getMonth());
      setCurrentDay(d.getDate());
    }
    setExpandedDay(null);
  }

  function goToNext() {
    if (viewMode === 'month') {
      if (currentMonth === 11) {
        setCurrentMonth(0);
        setCurrentYear((y) => y + 1);
      } else {
        setCurrentMonth((m) => m + 1);
      }
    } else if (viewMode === 'week') {
      const d = new Date(currentYear, currentMonth, currentDay);
      d.setDate(d.getDate() + 7);
      setCurrentYear(d.getFullYear());
      setCurrentMonth(d.getMonth());
      setCurrentDay(d.getDate());
    } else {
      const d = new Date(currentYear, currentMonth, currentDay);
      d.setDate(d.getDate() + 1);
      setCurrentYear(d.getFullYear());
      setCurrentMonth(d.getMonth());
      setCurrentDay(d.getDate());
    }
    setExpandedDay(null);
  }

  function goToToday() {
    const today = new Date();
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
    setCurrentDay(today.getDate());
    setExpandedDay(null);
  }

  function headerTitle(): string {
    if (viewMode === 'month') return `${MONTH_NAMES[currentMonth]} ${currentYear}`;
    if (viewMode === 'week') {
      const start = buildWeekStart(currentYear, currentMonth, currentDay);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
      return `${start.toLocaleDateString(undefined, opts)} — ${end.toLocaleDateString(undefined, opts)}, ${end.getFullYear()}`;
    }
    return singleDay.date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  if (!project || !allViews) {
    return (
      <div className="flex h-full flex-col">
        <div className="mt-3 flex-1 overflow-auto">
          <SkeletonCalendar />
        </div>
      </div>
    );
  }

  const showEmpty = !tasksLoading && tasks.length === 0;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        breadcrumbs={[
          { label: 'Spaces', href: '/spaces' },
          { label: project.key, href: `/calendar/${project.uuid}` },
          { label: 'Calendar' },
        ]}
        favorite={{ path: pagePath, label: `${project.name} / Calendar` }}
        viewSwitcher={
          <div className="flex flex-wrap items-center gap-2">
            {projectUuid && <ProjectViewSwitcher projectUuid={projectUuid} />}
            {projectUuid && views && (
              <ViewTabBar
                projectUuid={projectUuid}
                views={views}
                activeUuid={activeView?.uuid}
                isDirty={isDirty}
              />
            )}
          </div>
        }
        tools={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => exportTasksAsCsv(`${project.key}-calendar`, tasks, project.key)}
            disabled={tasks.length === 0}
            aria-label="Export visible tasks as CSV"
            title="Export visible tasks as CSV"
          >
            <Icon name="Download" size="sm" /> <span className="hidden sm:inline">Export CSV</span>
          </Button>
        }
        primaryAction={
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Icon name="Plus" size="sm" /> New task
            </Button>
            <ProjectActionsMenu project={project} />
          </div>
        }
      />

      <FilterBar config={localConfig} onChange={setLocalConfig} />
      {isDirty && (
        <ViewChangesBanner
          onSave={() => activeView && updateView.mutate({ uuid: activeView.uuid, config: localConfig })}
          onSaveAsNew={async () => {
            if (!projectUuid) return;
            const created = await createView.mutateAsync({
              projectUuid,
              name: `${activeView?.name ?? 'View'} copy`,
              viewType: 'calendar',
              config: localConfig,
              visibility: 'private',
            });
            navigate(`/calendar/${projectUuid}/v/${created.uuid}`);
          }}
          onReset={() => activeView && setLocalConfig(activeView.config)}
          saving={updateView.isPending || createView.isPending}
        />
      )}

      {/* View-mode toggle + undated chip */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-slate-200 dark:border-slate-700" role="group" aria-label="Calendar view">
          <button
            type="button"
            onClick={() => setViewMode('month')}
            data-cy="calendar-view-month"
            className={`whitespace-nowrap shrink-0 px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'month'
                ? 'bg-brand-500 text-white'
                : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
            aria-pressed={viewMode === 'month'}
          >
            Month
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            data-cy="calendar-view-week"
            className={`whitespace-nowrap shrink-0 border-l border-slate-200 px-3 py-1.5 text-xs font-medium transition-colors dark:border-slate-700 ${
              viewMode === 'week'
                ? 'bg-brand-500 text-white'
                : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
            aria-pressed={viewMode === 'week'}
          >
            Week
          </button>
          <button
            type="button"
            onClick={() => setViewMode('day')}
            data-cy="calendar-view-day"
            className={`whitespace-nowrap shrink-0 border-l border-slate-200 px-3 py-1.5 text-xs font-medium transition-colors dark:border-slate-700 ${
              viewMode === 'day'
                ? 'bg-brand-500 text-white'
                : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
            aria-pressed={viewMode === 'day'}
          >
            Day
          </button>
        </div>

        {undatedTasks.length > 0 && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowUndatedPopover((v) => !v)}
              data-cy="undated-tasks-chip"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-400 dark:hover:bg-amber-900/30"
              aria-expanded={showUndatedPopover}
              aria-label={`${undatedTasks.length} tasks without due date`}
            >
              <Icon name="AlertCircle" size={12} />
              {undatedTasks.length} task{undatedTasks.length === 1 ? '' : 's'} without due date
            </button>
            {showUndatedPopover && (
              <div
                className="absolute left-0 top-full z-30 mt-1 max-h-80 w-80 overflow-auto rounded-lg border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-800"
                data-cy="undated-tasks-popover"
              >
                <div className="mb-1 px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Tasks without a due date
                </div>
                <ul className="space-y-0.5">
                  {undatedTasks.map((t) => (
                    <li key={t.uuid}>
                      <button
                        type="button"
                        onClick={() => { setSelectedTask(t); setShowUndatedPopover(false); }}
                        className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        <span className={`inline-block h-2 w-2 flex-shrink-0 rounded-full ${priorityDotColor(t.priority)}`} />
                        <TaskTypeIcon type={t.type} size={11} />
                        <span className="truncate text-slate-700 dark:text-slate-300">{t.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Period navigation */}
      <div className="mt-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          {headerTitle()}
        </h2>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={goToPrevious} aria-label="Previous period" className="whitespace-nowrap shrink-0">
            <Icon name="ChevronLeft" size="md" />
          </Button>
          <Button variant="secondary" size="sm" onClick={goToToday} className="whitespace-nowrap shrink-0">
            Today
          </Button>
          <Button variant="ghost" size="sm" onClick={goToNext} aria-label="Next period" className="whitespace-nowrap shrink-0">
            <Icon name="ChevronRight" size="md" />
          </Button>
        </div>
      </div>

      {/* Calendar body */}
      <div ref={rootRef} className="mt-3 flex-1 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
        {tasksLoading ? (
          <SkeletonCalendar />
        ) : showEmpty ? (
          <div className="mx-auto max-w-xl p-8">
            <EmptyState
              icon="Calendar"
              title="No scheduled tasks"
              description="Tasks with a due date will appear on this calendar. Set a due date on any task or create a new one to get started."
              action={
                <Button size="sm" onClick={() => setShowCreate(true)}>
                  <Icon name="Plus" size="sm" /> New task
                </Button>
              }
            />
          </div>
        ) : viewMode === 'month' ? (
          <MonthGrid
            days={calendarDays}
            tasksByDate={tasksByDate}
            expandedDay={expandedDay}
            onExpand={(key) => (isMobileView ? setDaySheetKey(key) : setExpandedDay(key))}
            onCollapse={() => setExpandedDay(null)}
            onDayClick={isMobileView ? (key) => setDaySheetKey(key) : undefined}
            onTaskClick={setSelectedTask}
            containerWidth={containerWidth}
          />
        ) : viewMode === 'week' ? (
          <WeekAgenda
            days={weekDays}
            tasksByDate={tasksByDate}
            onTaskClick={setSelectedTask}
          />
        ) : (
          <DayAgenda
            day={singleDay}
            tasks={tasksByDate.get(singleDay.dateKey) ?? []}
            onTaskClick={setSelectedTask}
          />
        )}
      </div>

      {/* Task detail panel */}
      <Suspense fallback={null}>
        <TaskDetailPanel
          task={selectedTask}
          projectKey={project.key}
          projectUuid={project.uuid}
          open={!!selectedTask}
          onOpenChange={(v) => !v && setSelectedTask(null)}
        />
      </Suspense>
      <CreateTaskDialog
        projectUuid={project.uuid}
        open={showCreate}
        onOpenChange={setShowCreate}
      />

      {/* Mobile day sheet — full task list for the tapped day */}
      <Dialog
        open={!!daySheetKey}
        onOpenChange={(v) => !v && setDaySheetKey(null)}
        title={daySheetKey ? new Date(daySheetKey).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}
        size="md"
      >
        <ul className="space-y-1.5">
          {(daySheetKey ? tasksByDate.get(daySheetKey) ?? [] : []).map((task) => (
            <li key={task.uuid}>
              <button
                type="button"
                onClick={() => { setDaySheetKey(null); setSelectedTask(task); }}
                className="flex w-full items-center gap-2 rounded-md p-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${priorityDotColor(task.priority)}`} />
                <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {project.key}-{task.taskNumber}
                </span>
                <span className="line-clamp-2 flex-1 text-slate-900 dark:text-slate-100">{task.title}</span>
              </button>
            </li>
          ))}
          {daySheetKey && (tasksByDate.get(daySheetKey) ?? []).length === 0 && (
            <li className="rounded-md p-3 text-center text-sm text-slate-500 dark:text-slate-400">
              No tasks scheduled.
            </li>
          )}
        </ul>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// View sub-components
// ---------------------------------------------------------------------------

interface MonthGridProps {
  days: CalendarDay[];
  tasksByDate: Map<string, Task[]>;
  expandedDay: string | null;
  onExpand: (dateKey: string) => void;
  onCollapse: () => void;
  onDayClick?: (dateKey: string) => void;
  onTaskClick: (task: Task) => void;
  containerWidth: number;
}

function MonthGrid({ days, tasksByDate, expandedDay, onExpand, onCollapse, onDayClick, onTaskClick, containerWidth }: MonthGridProps) {
  const isMobile = containerWidth < 640;
  const maxVisible = isMobile ? MAX_VISIBLE_TASKS_MOBILE : MAX_VISIBLE_TASKS;

  return (
    <div>
      <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-700">
        {DAYS_OF_WEEK.map((day, i) => (
          <div
            key={day}
            className={`px-2 py-2 text-center text-xs font-medium uppercase tracking-wider ${
              i === 0 || i === 6
                ? 'bg-slate-100 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400'
                : 'bg-white text-slate-500 dark:bg-slate-900 dark:text-slate-400'
            }`}
          >
            <span className="sm:hidden">{day[0]}</span>
            <span className="hidden sm:inline">{day}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const dayTasks = tasksByDate.get(day.dateKey) ?? [];
          const isExpanded = expandedDay === day.dateKey;
          const visibleTasks = isExpanded ? dayTasks : dayTasks.slice(0, maxVisible);
          const hiddenCount = dayTasks.length - maxVisible;

          return (
            <div
              key={day.dateKey}
              className={`min-h-[60px] sm:min-h-[100px] border-b border-r border-slate-200 p-1.5 dark:border-slate-700 ${
                day.isWeekend
                  ? 'bg-slate-50 dark:bg-slate-800/30'
                  : 'bg-white dark:bg-slate-900'
              } ${
                !day.isCurrentMonth ? 'opacity-40' : ''
              } ${
                day.isToday
                  ? 'ring-2 ring-inset ring-brand-500 dark:ring-brand-400'
                  : ''
              }`}
            >
              {onDayClick ? (
                <button
                  type="button"
                  onClick={() => onDayClick(day.dateKey)}
                  className={`mb-1 block w-full text-right text-xs font-medium ${
                    day.isToday
                      ? 'text-brand-600 dark:text-brand-400'
                      : day.isCurrentMonth
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-slate-400 dark:text-slate-600'
                  }`}
                  aria-label={`View tasks for ${day.dateKey}`}
                >
                  {day.date.getDate()}
                </button>
              ) : (
                <div
                  className={`mb-1 text-right text-xs font-medium ${
                    day.isToday
                      ? 'text-brand-600 dark:text-brand-400'
                      : day.isCurrentMonth
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {day.date.getDate()}
                </div>
              )}

              <div className="space-y-0.5">
                {visibleTasks.map((task) => (
                  <button
                    key={task.uuid}
                    className="flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-2xs sm:text-tiny leading-tight hover:bg-slate-100 dark:hover:bg-slate-700/60"
                    onClick={() => onTaskClick(task)}
                    title={task.title}
                  >
                    <span
                      className={`inline-block h-2 w-2 flex-shrink-0 rounded-full ${priorityDotColor(task.priority)}`}
                    />
                    <TaskTypeIcon type={task.type} size={11} />
                    <span className="truncate text-slate-700 dark:text-slate-300">
                      {task.title}
                    </span>
                  </button>
                ))}
                {!isExpanded && hiddenCount > 0 && (
                  <button
                    className="w-full rounded px-1.5 py-0.5 text-left text-tiny font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-900/20"
                    onClick={() => onExpand(day.dateKey)}
                  >
                    +{hiddenCount} more
                  </button>
                )}
                {isExpanded && dayTasks.length > maxVisible && (
                  <button
                    className="w-full rounded px-1.5 py-0.5 text-left text-tiny font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700/60"
                    onClick={onCollapse}
                  >
                    Show less
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface WeekAgendaProps {
  days: CalendarDay[];
  tasksByDate: Map<string, Task[]>;
  onTaskClick: (task: Task) => void;
}

function WeekAgenda({ days, tasksByDate, onTaskClick }: WeekAgendaProps) {
  return (
    <div data-cy="calendar-week-view" className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-7 sm:divide-x sm:divide-y-0 dark:divide-slate-700">
      {days.map((day) => {
        const dayTasks = tasksByDate.get(day.dateKey) ?? [];
        return (
          <div
            key={day.dateKey}
            className={`min-h-[120px] p-2 ${
              day.isWeekend ? 'bg-slate-50 dark:bg-slate-800/30' : 'bg-white dark:bg-slate-900'
            } ${day.isToday ? 'ring-2 ring-inset ring-brand-500 dark:ring-brand-400' : ''}`}
          >
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {DAYS_OF_WEEK[day.date.getDay()]}
              </span>
              <span className={`text-sm font-semibold ${
                day.isToday ? 'text-brand-600 dark:text-brand-400' : 'text-slate-700 dark:text-slate-300'
              }`}>
                {day.date.getDate()}
              </span>
            </div>
            <div className="space-y-1">
              {dayTasks.length === 0 ? (
                <div className="text-xs text-slate-400 dark:text-slate-600">No tasks</div>
              ) : (
                dayTasks.map((task) => (
                  <button
                    key={task.uuid}
                    className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-700/60"
                    onClick={() => onTaskClick(task)}
                    title={task.title}
                  >
                    <span className={`inline-block h-2 w-2 flex-shrink-0 rounded-full ${priorityDotColor(task.priority)}`} />
                    <TaskTypeIcon type={task.type} size={12} />
                    <span className="truncate text-slate-700 dark:text-slate-300">{task.title}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface DayAgendaProps {
  day: CalendarDay;
  tasks: Task[];
  onTaskClick: (task: Task) => void;
}

function DayAgenda({ day, tasks, onTaskClick }: DayAgendaProps) {
  return (
    <div data-cy="calendar-day-view" className="p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className={`text-base font-semibold ${
          day.isToday ? 'text-brand-600 dark:text-brand-400' : 'text-slate-700 dark:text-slate-300'
        }`}>
          {day.date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {tasks.length} task{tasks.length === 1 ? '' : 's'}
        </span>
      </div>
      {tasks.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No tasks due on this day.
        </div>
      ) : (
        <ul className="space-y-1">
          {tasks.map((task) => (
            <li key={task.uuid}>
              <button
                className="flex w-full items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-left text-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700/60"
                onClick={() => onTaskClick(task)}
              >
                <span className={`inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full ${priorityDotColor(task.priority)}`} />
                <TaskTypeIcon type={task.type} size={13} />
                <span className="truncate text-slate-700 dark:text-slate-300">{task.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
