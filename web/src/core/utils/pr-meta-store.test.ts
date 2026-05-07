import { describe, it, expect } from 'vitest';
import {
  PR_PRIORITY_ORDER,
  clearMetaFor,
  getMetaFor,
  prKey,
  reorderPr,
  setPriorityFor,
} from './pr-meta-store';

describe('pr-meta-store', () => {
  it('prKey is a stable repo#number string', () => {
    expect(prKey('Acme/web', 42)).toBe('Acme/web#42');
  });

  it('returns default meta when nothing is stored', () => {
    expect(getMetaFor({}, 'Acme/web', 1)).toEqual({ priority: 'none' });
  });

  it('priority sort order puts urgent first and none last', () => {
    const ordered = (['none', 'medium', 'urgent', 'low', 'high'] as const)
      .slice()
      .sort((a, b) => PR_PRIORITY_ORDER[a] - PR_PRIORITY_ORDER[b]);
    expect(ordered).toEqual(['urgent', 'high', 'medium', 'low', 'none']);
  });

  it('setPriorityFor stores the priority and clearing it back to none drops the entry', () => {
    let m = setPriorityFor({}, 'Acme/web', 1, 'high');
    expect(getMetaFor(m, 'Acme/web', 1).priority).toBe('high');
    m = setPriorityFor(m, 'Acme/web', 1, 'none');
    // No manualOrder either, so the entry should have been pruned to keep
    // localStorage tidy.
    expect(m).not.toHaveProperty('Acme/web#1');
  });

  it('setPriorityFor preserves manualOrder when clearing the priority', () => {
    const seeded = { 'Acme/web#7': { priority: 'high' as const, manualOrder: 4096 } };
    const cleared = setPriorityFor(seeded, 'Acme/web', 7, 'none');
    expect(cleared['Acme/web#7']).toEqual({ priority: 'none', manualOrder: 4096 });
  });

  it('reorderPr inserts between two neighbours using the midpoint', () => {
    // Three items already ordered with manual values 1024, 2048, 3072.
    const seeded = {
      'r/a#1': { priority: 'none' as const, manualOrder: 1024 },
      'r/a#2': { priority: 'none' as const, manualOrder: 2048 },
      'r/a#3': { priority: 'none' as const, manualOrder: 3072 },
    };
    // Drag #3 between #1 and #2 — `withoutDragged` is [#1, #2].
    const next = reorderPr(
      seeded,
      'r/a',
      3,
      [
        { repo: 'r/a', number: 1, manualOrder: 1024 },
        { repo: 'r/a', number: 2, manualOrder: 2048 },
      ],
      1,
    );
    expect(next['r/a#3'].manualOrder).toBe(1536);
  });

  it('reorderPr drops to last position when no neighbours exist', () => {
    const next = reorderPr({}, 'r/a', 9, [], 0);
    expect(next['r/a#9'].manualOrder).toBe(1024);
  });

  it('clearMetaFor is a no-op when the entry is absent', () => {
    const empty = {};
    expect(clearMetaFor(empty, 'r', 1)).toBe(empty);
  });
});
