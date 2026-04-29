import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useRecents } from './use-recents';

const STORAGE_KEY = 'fp-recents';
const UUID_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const UUID_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const UUID_C = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

function seed(items: Array<{ label: string; path: string; timestamp?: number }>) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(items.map((i) => ({ timestamp: 0, ...i }))),
  );
}

describe('useRecents — pruneToKnownProjects (D-002)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('removes recents pointing to project UUIDs not in the known set', () => {
    seed([
      { label: 'Bugs / Board', path: `/board/${UUID_A}` },
      { label: 'Stale / List', path: `/list/${UUID_B}` },
      { label: 'Stale / Gantt', path: `/gantt/${UUID_C}` },
    ]);

    const { result } = renderHook(() => useRecents());
    expect(result.current.items).toHaveLength(3);

    act(() => {
      result.current.pruneToKnownProjects(new Set([UUID_A]));
    });

    expect(result.current.items.map((i) => i.path)).toEqual([`/board/${UUID_A}`]);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')).toHaveLength(1);
  });

  it('keeps recents whose path has no project UUID embedded (e.g. /standup, /inbox)', () => {
    seed([
      { label: 'Inbox', path: '/inbox' },
      { label: 'Standup', path: '/standup' },
      { label: 'Gone Project', path: `/board/${UUID_C}` },
    ]);

    const { result } = renderHook(() => useRecents());
    act(() => {
      result.current.pruneToKnownProjects(new Set([UUID_A]));
    });

    expect(result.current.items.map((i) => i.path).sort()).toEqual(['/inbox', '/standup']);
  });

  it('keeps every recent when every project UUID is known', () => {
    seed([
      { label: 'A / Board', path: `/board/${UUID_A}` },
      { label: 'B / List', path: `/list/${UUID_B}` },
    ]);

    const { result } = renderHook(() => useRecents());
    act(() => {
      result.current.pruneToKnownProjects(new Set([UUID_A, UUID_B]));
    });

    expect(result.current.items).toHaveLength(2);
  });

  it('drops every recent when the known set is empty (and entries reference projects)', () => {
    seed([
      { label: 'A / Board', path: `/board/${UUID_A}` },
      { label: 'B / List', path: `/list/${UUID_B}` },
    ]);

    const { result } = renderHook(() => useRecents());
    act(() => {
      result.current.pruneToKnownProjects(new Set());
    });

    expect(result.current.items).toHaveLength(0);
  });

  it('no-ops (preserves identity) when nothing is stale — avoids unnecessary re-renders', () => {
    seed([{ label: 'A / Board', path: `/board/${UUID_A}` }]);

    const { result } = renderHook(() => useRecents());
    const before = result.current.items;
    act(() => {
      result.current.pruneToKnownProjects(new Set([UUID_A]));
    });
    expect(result.current.items).toBe(before);
  });

  it('handles malformed / corrupted localStorage gracefully (returns empty array)', () => {
    localStorage.setItem(STORAGE_KEY, '{not-json');
    const { result } = renderHook(() => useRecents());
    expect(result.current.items).toEqual([]);
  });

  it('recognizes all view paths: board, list, gantt, calendar, mindmap', () => {
    seed([
      { label: 'A / Board', path: `/board/${UUID_A}` },
      { label: 'A / List', path: `/list/${UUID_A}` },
      { label: 'A / Gantt', path: `/gantt/${UUID_A}` },
      { label: 'A / Calendar', path: `/calendar/${UUID_A}` },
      { label: 'A / Mindmap', path: `/mindmap/${UUID_A}` },
    ]);

    const { result } = renderHook(() => useRecents());
    act(() => {
      result.current.pruneToKnownProjects(new Set([UUID_B])); // none match
    });
    expect(result.current.items).toHaveLength(0);
  });

  it('addRecent + pruneToKnownProjects compose correctly', () => {
    const { result } = renderHook(() => useRecents());

    act(() => {
      result.current.addRecent('A / Board', `/board/${UUID_A}`);
      result.current.addRecent('B / List', `/list/${UUID_B}`);
    });
    expect(result.current.items).toHaveLength(2);

    act(() => {
      result.current.pruneToKnownProjects(new Set([UUID_A]));
    });
    expect(result.current.items.map((i) => i.path)).toEqual([`/board/${UUID_A}`]);
  });

  it('caps total entries at 5 even after multiple addRecent calls', () => {
    const { result } = renderHook(() => useRecents());
    act(() => {
      for (let i = 0; i < 10; i++) {
        result.current.addRecent(`Item ${i}`, `/inbox?q=${i}`);
      }
    });
    expect(result.current.items.length).toBe(5);
  });

  it('addRecent dedupes by path (same path moves to top, not duplicated)', () => {
    const { result } = renderHook(() => useRecents());
    act(() => {
      result.current.addRecent('A', '/inbox');
      result.current.addRecent('B', '/standup');
      result.current.addRecent('A again', '/inbox');
    });
    expect(result.current.items).toHaveLength(2);
    expect(result.current.items[0].path).toBe('/inbox');
    expect(result.current.items[0].label).toBe('A again');
  });
});
