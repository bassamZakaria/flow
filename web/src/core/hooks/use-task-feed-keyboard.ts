import { useCallback, useEffect, useState } from 'react';
import type { Task } from '@/core/types/domain';

interface KeyboardActions {
  /** Open the focused task in the side panel. */
  onOpen: (task: Task) => void;
  /** Toggle multi-select on the focused task. */
  onToggleSelect: (uuid: string) => void;
  /** Range-select from the last anchor to the focused task. */
  onSelectRange: (uuid: string) => void;
  /** Drop the multi-select. */
  onClearSelection: () => void;
  /** Optional clear-focus signal (e.g. when Esc closes the panel and there's no selection). */
  onClearFocus?: () => void;
}

/**
 * Keyboard navigation for the TaskFeed. Returns the focused-row state and
 * binds j/k/Arrow/x/Shift+X/o/Enter/Esc to the document while the feed is
 * mounted. Disables itself when an input is focused or a dialog is open.
 *
 * Intentionally minimal compared to the full spec — extends as we
 * graduate features (s/p/d/@/c/?/[ ]) in follow-up PRs without touching
 * the consumer wiring.
 */
export function useTaskFeedKeyboard(
  tasks: Task[],
  actions: KeyboardActions,
  /** When true, the hook stops listening (e.g. side panel open). */
  disabled = false,
) {
  const [focusedUuid, setFocusedUuid] = useState<string | null>(null);

  // Drop the focus when the underlying task list shrinks below the focused row.
  useEffect(() => {
    if (!focusedUuid) return;
    if (!tasks.some((t) => t.uuid === focusedUuid)) {
      setFocusedUuid(null);
    }
  }, [tasks, focusedUuid]);

  const move = useCallback(
    (delta: 1 | -1) => {
      if (tasks.length === 0) return;
      const idx = focusedUuid ? tasks.findIndex((t) => t.uuid === focusedUuid) : -1;
      const next = idx < 0 ? (delta === 1 ? 0 : tasks.length - 1) : idx + delta;
      if (next < 0 || next >= tasks.length) return;
      setFocusedUuid(tasks[next].uuid);
    },
    [tasks, focusedUuid],
  );

  useEffect(() => {
    if (disabled) return;

    function isTypingTarget(e: KeyboardEvent): boolean {
      const t = e.target as HTMLElement | null;
      if (!t) return false;
      const tag = t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (t.isContentEditable) return true;
      return false;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e)) return;
      const focused = focusedUuid && tasks.find((t) => t.uuid === focusedUuid);
      switch (e.key) {
        case 'j':
        case 'ArrowDown':
          e.preventDefault();
          move(1);
          break;
        case 'k':
        case 'ArrowUp':
          e.preventDefault();
          move(-1);
          break;
        case 'g':
          if (e.shiftKey) {
            // Shift+G — jump to last
            if (tasks.length > 0) {
              e.preventDefault();
              setFocusedUuid(tasks[tasks.length - 1].uuid);
            }
          } else {
            // gg — jump to first (one-press for simplicity)
            if (tasks.length > 0) {
              e.preventDefault();
              setFocusedUuid(tasks[0].uuid);
            }
          }
          break;
        case 'x':
          if (focused) {
            e.preventDefault();
            if (e.shiftKey) actions.onSelectRange(focused.uuid);
            else actions.onToggleSelect(focused.uuid);
          }
          break;
        case 'X':
          if (focused) {
            e.preventDefault();
            actions.onSelectRange(focused.uuid);
          }
          break;
        case 'o':
        case 'Enter':
          if (focused) {
            e.preventDefault();
            actions.onOpen(focused);
          }
          break;
        case 'Escape':
          // The detail panel handles its own Escape. If the panel isn't
          // open, the consumer hook's `disabled` flag is false — clear
          // selection or focus instead.
          actions.onClearSelection();
          actions.onClearFocus?.();
          break;
        default:
          return;
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [disabled, tasks, focusedUuid, move, actions]);

  return { focusedUuid, setFocusedUuid };
}
