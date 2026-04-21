import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  Star,
  Trello,
} from 'lucide-react';
import { useProject } from '@/core/hooks/use-projects';
import { Breadcrumbs } from '@/ui/components/shared/breadcrumbs';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import { useDebounce } from '@/core/hooks/use-debounce';
import { TaskDetailPanel } from '@/ui/components/task/task-detail-panel';
import { CreateTaskDialog } from '@/ui/components/task/create-task-dialog';
import { FilterBar, useFilterState } from '@/ui/components/shared/filter-bar';
import { Button } from '@/ui/primitives/button';
import { Task, Label } from '@/core/types/domain';
import { apiClient } from '@/core/api/client';
import { PageSpinner } from '@/ui/components/shared/spinner';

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
    // Parse as YYYY-MM-DD from the ISO string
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

const MAX_VISIBLE_TASKS = 3;
const MAX_VISIBLE_TASKS_MOBILE = 2;

export function CalendarPage() {
  const { projectUuid } = useParams();
  const { data: project } = useProject(projectUuid);
  const { workspace: ws } = useCurrentWorkspace();
  const flags = useFeatureFlags();

  const now = new Date();
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());

  const [filters, setFilters] = useFilterState();
  const debouncedSearch = useDebounce(filters.q, 300);
  const { data: tasksData } = useTasksForProject(projectUuid, {
    pageSize: 200,
    q: debouncedSearch || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    type: filters.type || undefined,
    phase: filters.phase || undefined,
    labelUuid: filters.label || undefined,
  });
  const tasks = tasksData?.items ?? [];

  const { data: labels } = useQuery({
    queryKey: ['labels', ws?.uuid],
    queryFn: () => apiClient.get<Label[]>(`/workspaces/${ws!.uuid}/labels`),
    enabled: !!ws,
  });

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);

  const { addRecent } = useRecents();
  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const pagePath = `/calendar/${projectUuid}`;
  const fav = isFavorite(pagePath);

  useEffect(() => {
    if (project) addRecent(`${project.name} / Calendar`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const calendarDays = useMemo(
    () => buildCalendarGrid(currentYear, currentMonth),
    [currentYear, currentMonth],
  );

  const tasksByDate = useMemo(() => groupTasksByDate(tasks), [tasks]);

  function goToPreviousMonth() {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
    setExpandedDay(null);
  }

  function goToNextMonth() {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
    setExpandedDay(null);
  }

  function goToToday() {
    const today = new Date();
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
    setExpandedDay(null);
  }

  if (!project) return <PageSpinner label="Loading calendar..." />;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Breadcrumbs items={[
            { label: 'Projects', href: '/projects' },
            { label: project.key, href: `/calendar/${project.uuid}` },
            { label: 'Calendar' },
          ]} />
          <button
            onClick={() => fav ? removeFavorite(pagePath) : addFavorite(`${project.name} / Calendar`, pagePath)}
            className="rounded p-1 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
            aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star size={16} className={fav ? 'fill-amber-400 text-amber-400' : ''} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/board/${project.uuid}`}>
            <Button variant="ghost" size="sm"><Trello size={14} /> <span className="hidden sm:inline">Board</span></Button>
          </Link>
          <Link to={`/list/${project.uuid}`}>
            <Button variant="ghost" size="sm"><List size={14} /> <span className="hidden sm:inline">List</span></Button>
          </Link>
          {flags.ganttEnabled && (
            <Link to={`/gantt/${project.uuid}`}>
              <Button variant="ghost" size="sm"><BarChart3 size={14} /> <span className="hidden sm:inline">Gantt</span></Button>
            </Link>
          )}
          <Button variant="secondary" size="sm"><Calendar size={14} /> <span className="hidden sm:inline">Calendar</span></Button>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> New task
          </Button>
        </div>
      </div>

      <FilterBar value={filters} onChange={setFilters} labels={labels ?? []} projectUuid={projectUuid} />

      {/* Month navigation */}
      <div className="mt-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          {MONTH_NAMES[currentMonth]} {currentYear}
        </h2>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={goToPreviousMonth}>
            <ChevronLeft size={16} />
          </Button>
          <Button variant="secondary" size="sm" onClick={goToToday}>
            Today
          </Button>
          <Button variant="ghost" size="sm" onClick={goToNextMonth}>
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>

      {/* Calendar grid */}
      <div className="mt-3 flex-1 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
        {/* Day-of-week headers */}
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

        {/* Day cells */}
        <div className="grid grid-cols-7">
          {calendarDays.map((day) => {
            const dayTasks = tasksByDate.get(day.dateKey) ?? [];
            const isExpanded = expandedDay === day.dateKey;
            const isMobile = window.innerWidth < 640;
            const maxVisible = isMobile ? MAX_VISIBLE_TASKS_MOBILE : MAX_VISIBLE_TASKS;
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
                {/* Day number */}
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

                {/* Task pills */}
                <div className="space-y-0.5">
                  {visibleTasks.map((task) => (
                    <button
                      key={task.uuid}
                      className="flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[10px] sm:text-[11px] leading-tight hover:bg-slate-100 dark:hover:bg-slate-700/60"
                      onClick={() => setSelectedTask(task)}
                      title={task.title}
                    >
                      <span
                        className={`inline-block h-2 w-2 flex-shrink-0 rounded-full ${priorityDotColor(task.priority)}`}
                      />
                      <span className="truncate text-slate-700 dark:text-slate-300">
                        {task.title}
                      </span>
                    </button>
                  ))}
                  {!isExpanded && hiddenCount > 0 && (
                    <button
                      className="w-full rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-900/20"
                      onClick={() => setExpandedDay(day.dateKey)}
                    >
                      +{hiddenCount} more
                    </button>
                  )}
                  {isExpanded && dayTasks.length > maxVisible && (
                    <button
                      className="w-full rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700/60"
                      onClick={() => setExpandedDay(null)}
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

      {/* Task detail panel */}
      <TaskDetailPanel
        task={selectedTask}
        projectKey={project.key}
        projectUuid={project.uuid}
        open={!!selectedTask}
        onOpenChange={(v) => !v && setSelectedTask(null)}
      />
      <CreateTaskDialog
        projectUuid={project.uuid}
        open={showCreate}
        onOpenChange={setShowCreate}
      />
    </div>
  );
}
