import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  TaskOverallStatus,
  TaskPriority,
  TaskType,
  type Task,
} from '@/core/types/domain';
import { TaskFeed } from './task-feed';

function buildTask(overrides: Partial<Task> = {}): Task {
  const base: Task = {
    id: overrides.id ?? Math.floor(Math.random() * 100000),
    uuid: overrides.uuid ?? `t-${Math.random()}`,
    projectId: 1,
    taskNumber: 1,
    title: 'Task title',
    type: TaskType.Task,
    overallStatus: TaskOverallStatus.Todo,
    currentDevAttempt: 0,
    priority: TaskPriority.Medium,
    estimatedTotalMinutes: 0,
    position: 0,
  };
  return { ...base, ...overrides };
}

const handlers = {
  onToggleSelect: vi.fn(),
  onOpenTask: vi.fn(),
  onChangePriority: vi.fn(),
  onChangeDueDate: vi.fn(),
  onClearFilters: vi.fn(),
  onCreateTask: vi.fn(),
};

describe('TaskFeed', () => {
  it('renders a workflow-ordered status lane per occupied status', () => {
    const tasks = [
      buildTask({ uuid: 't-1', title: 'Active 1', overallStatus: TaskOverallStatus.Active }),
      buildTask({ uuid: 't-2', title: 'Todo 1', overallStatus: TaskOverallStatus.Todo }),
      buildTask({ uuid: 't-3', title: 'Done 1', overallStatus: TaskOverallStatus.Done }),
    ];
    render(
      <TaskFeed
        tasks={tasks}
        groupBy="overallStatus"
        storageNamespace="test-status"
        selectedUuids={new Set()}
        onToggleSelect={handlers.onToggleSelect}
        onOpenTask={handlers.onOpenTask}
        onChangePriority={handlers.onChangePriority}
        onChangeDueDate={handlers.onChangeDueDate}
        hasActiveFilters={false}
        projectKeyFallback="PROJ"
      />,
    );

    // Workflow-aware ordering: Todo → Active (in-progress) → Done.
    const laneButtons = screen.getAllByRole('button', { expanded: true });
    const labels = laneButtons.map((b) => b.textContent ?? '');
    const todoIdx = labels.findIndex((l) => l.startsWith('Todo'));
    const activeIdx = labels.findIndex((l) => l.startsWith('Active'));
    const doneIdx = labels.findIndex((l) => l.startsWith('Done'));
    expect(todoIdx).toBeGreaterThanOrEqual(0);
    expect(activeIdx).toBeGreaterThan(todoIdx);
    expect(doneIdx).toBeGreaterThan(activeIdx);

    expect(screen.getByText('Todo 1')).toBeInTheDocument();
    expect(screen.getByText('Active 1')).toBeInTheDocument();
    expect(screen.getByText('Done 1')).toBeInTheDocument();
  });

  it('shows the filter-aware empty state when no tasks match', () => {
    render(
      <TaskFeed
        tasks={[]}
        groupBy="overallStatus"
        storageNamespace="test-empty-filtered"
        selectedUuids={new Set()}
        onToggleSelect={handlers.onToggleSelect}
        onOpenTask={handlers.onOpenTask}
        onChangePriority={handlers.onChangePriority}
        onChangeDueDate={handlers.onChangeDueDate}
        hasActiveFilters
        onClearFilters={handlers.onClearFilters}
      />,
    );
    expect(screen.getByText(/No tasks match these filters/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(handlers.onClearFilters).toHaveBeenCalledTimes(1);
  });

  it('shows the create-first-task empty state when no filters are active', () => {
    render(
      <TaskFeed
        tasks={[]}
        groupBy="overallStatus"
        storageNamespace="test-empty"
        selectedUuids={new Set()}
        onToggleSelect={handlers.onToggleSelect}
        onOpenTask={handlers.onOpenTask}
        onChangePriority={handlers.onChangePriority}
        onChangeDueDate={handlers.onChangeDueDate}
        hasActiveFilters={false}
        onCreateTask={handlers.onCreateTask}
      />,
    );
    expect(screen.getByText(/No tasks yet/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /new task/i }));
    expect(handlers.onCreateTask).toHaveBeenCalledTimes(1);
  });

  it('toggles a lane collapsed/expanded when clicking the header', () => {
    const tasks = [buildTask({ uuid: 't-1', title: 'Visible task' })];
    render(
      <TaskFeed
        tasks={tasks}
        groupBy="overallStatus"
        storageNamespace="test-collapse"
        selectedUuids={new Set()}
        onToggleSelect={handlers.onToggleSelect}
        onOpenTask={handlers.onOpenTask}
        onChangePriority={handlers.onChangePriority}
        onChangeDueDate={handlers.onChangeDueDate}
        hasActiveFilters={false}
        projectKeyFallback="PROJ"
      />,
    );

    expect(screen.getByText('Visible task')).toBeInTheDocument();
    const laneToggle = screen.getByRole('button', { expanded: true, name: /todo/i });
    fireEvent.click(laneToggle);
    expect(screen.queryByText('Visible task')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { expanded: false, name: /todo/i }));
    expect(screen.getByText('Visible task')).toBeInTheDocument();
  });

  it('opens the task detail when the row body is clicked', () => {
    const tasks = [buildTask({ uuid: 't-1', title: 'Click me' })];
    render(
      <TaskFeed
        tasks={tasks}
        groupBy="overallStatus"
        storageNamespace="test-open"
        selectedUuids={new Set()}
        onToggleSelect={handlers.onToggleSelect}
        onOpenTask={handlers.onOpenTask}
        onChangePriority={handlers.onChangePriority}
        onChangeDueDate={handlers.onChangeDueDate}
        hasActiveFilters={false}
        projectKeyFallback="PROJ"
      />,
    );
    fireEvent.click(screen.getByText('Click me'));
    expect(handlers.onOpenTask).toHaveBeenCalledTimes(1);
    expect(handlers.onOpenTask).toHaveBeenCalledWith(expect.objectContaining({ uuid: 't-1' }));
  });
});
