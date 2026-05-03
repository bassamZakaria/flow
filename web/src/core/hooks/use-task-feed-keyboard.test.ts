import { describe, it, expect, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  TaskOverallStatus,
  TaskPriority,
  TaskType,
  type Task,
} from '@/core/types/domain';
import { useTaskFeedKeyboard } from './use-task-feed-keyboard';

function buildTask(uuid: string, title: string): Task {
  return {
    id: parseInt(uuid.replace(/[^0-9]/g, ''), 10) || Math.floor(Math.random() * 1000),
    uuid,
    projectId: 1,
    taskNumber: 1,
    title,
    type: TaskType.Task,
    overallStatus: TaskOverallStatus.Todo,
    currentDevAttempt: 0,
    priority: TaskPriority.Medium,
    estimatedTotalMinutes: 0,
    position: 0,
  };
}

function press(key: string, opts: { shiftKey?: boolean } = {}) {
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key, shiftKey: !!opts.shiftKey, bubbles: true }),
  );
}

describe('useTaskFeedKeyboard', () => {
  it('j/k move focus through the task list', () => {
    const tasks = [buildTask('t-1', 'A'), buildTask('t-2', 'B'), buildTask('t-3', 'C')];
    const actions = {
      onOpen: vi.fn(),
      onToggleSelect: vi.fn(),
      onSelectRange: vi.fn(),
      onClearSelection: vi.fn(),
    };
    const { result } = renderHook(() => useTaskFeedKeyboard(tasks, actions));

    expect(result.current.focusedUuid).toBeNull();
    act(() => press('j'));
    expect(result.current.focusedUuid).toBe('t-1');
    act(() => press('j'));
    expect(result.current.focusedUuid).toBe('t-2');
    act(() => press('k'));
    expect(result.current.focusedUuid).toBe('t-1');
  });

  it('o opens the focused task; Enter does the same', () => {
    const tasks = [buildTask('t-1', 'A')];
    const actions = {
      onOpen: vi.fn(),
      onToggleSelect: vi.fn(),
      onSelectRange: vi.fn(),
      onClearSelection: vi.fn(),
    };
    renderHook(() => useTaskFeedKeyboard(tasks, actions));
    act(() => press('j'));
    act(() => press('o'));
    expect(actions.onOpen).toHaveBeenCalledTimes(1);
    expect(actions.onOpen.mock.calls[0][0].uuid).toBe('t-1');
    act(() => press('Enter'));
    expect(actions.onOpen).toHaveBeenCalledTimes(2);
  });

  it('x toggles selection on the focused row; Shift+x range-selects', () => {
    const tasks = [buildTask('t-1', 'A'), buildTask('t-2', 'B'), buildTask('t-3', 'C')];
    const actions = {
      onOpen: vi.fn(),
      onToggleSelect: vi.fn(),
      onSelectRange: vi.fn(),
      onClearSelection: vi.fn(),
    };
    renderHook(() => useTaskFeedKeyboard(tasks, actions));
    act(() => press('j'));
    act(() => press('x'));
    expect(actions.onToggleSelect).toHaveBeenCalledWith('t-1');
    act(() => press('j'));
    act(() => press('j'));
    act(() => press('x', { shiftKey: true }));
    expect(actions.onSelectRange).toHaveBeenLastCalledWith('t-3');
  });

  it('Escape clears the selection', () => {
    const tasks = [buildTask('t-1', 'A')];
    const actions = {
      onOpen: vi.fn(),
      onToggleSelect: vi.fn(),
      onSelectRange: vi.fn(),
      onClearSelection: vi.fn(),
    };
    renderHook(() => useTaskFeedKeyboard(tasks, actions));
    act(() => press('Escape'));
    expect(actions.onClearSelection).toHaveBeenCalledTimes(1);
  });

  it('disables itself when `disabled` flag is true', () => {
    const tasks = [buildTask('t-1', 'A')];
    const actions = {
      onOpen: vi.fn(),
      onToggleSelect: vi.fn(),
      onSelectRange: vi.fn(),
      onClearSelection: vi.fn(),
    };
    const { result } = renderHook(() => useTaskFeedKeyboard(tasks, actions, true));
    act(() => press('j'));
    // Focused state stays null because the hook's listener never registered.
    expect(result.current.focusedUuid).toBeNull();
  });

  it('does not fire when an INPUT has focus', () => {
    const tasks = [buildTask('t-1', 'A')];
    const actions = {
      onOpen: vi.fn(),
      onToggleSelect: vi.fn(),
      onSelectRange: vi.fn(),
      onClearSelection: vi.fn(),
    };
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    const { result } = renderHook(() => useTaskFeedKeyboard(tasks, actions));
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'j', bubbles: true }),
      );
    });
    expect(result.current.focusedUuid).toBeNull();
    document.body.removeChild(input);
  });
});
