import {
  diffSnapshots,
  mapClickupPriority,
  mapClickupStatus,
  msToDate,
  msToMinutes,
} from '@/apps/clickup-sync/clickup-sync.utils';
import { TaskOverallStatus, TaskPriority } from '@/common/enums/domain.enums';

describe('clickup-sync utils', () => {
  it('auto-maps by clickup status type', () => {
    expect(mapClickupStatus({ status: 'to do', type: 'open' }, {})).toBe(TaskOverallStatus.Todo);
    expect(mapClickupStatus({ status: 'in progress', type: 'custom' }, {})).toBe(TaskOverallStatus.Active);
    expect(mapClickupStatus({ status: 'complete', type: 'done' }, {})).toBe(TaskOverallStatus.Done);
    expect(mapClickupStatus({ status: 'closed', type: 'closed' }, {})).toBe(TaskOverallStatus.Cancelled);
    expect(mapClickupStatus(undefined, {})).toBe(TaskOverallStatus.Todo);
    expect(mapClickupStatus({ status: 'weird', type: 'unknown' }, {})).toBe(TaskOverallStatus.Todo);
  });

  it('per-list override by name wins over type', () => {
    expect(
      mapClickupStatus({ status: 'Blocked', type: 'custom' }, { blocked: TaskOverallStatus.Todo }),
    ).toBe(TaskOverallStatus.Todo);
  });

  it('maps priority', () => {
    expect(mapClickupPriority('urgent')).toBe(TaskPriority.Urgent);
    expect(mapClickupPriority('high')).toBe(TaskPriority.High);
    expect(mapClickupPriority('normal')).toBe(TaskPriority.Medium);
    expect(mapClickupPriority('low')).toBe(TaskPriority.Low);
    expect(mapClickupPriority(undefined)).toBe(TaskPriority.None);
    expect(mapClickupPriority(null)).toBe(TaskPriority.None);
  });

  it('converts ms-epoch strings and estimates', () => {
    expect(msToDate('1717200000000')?.toISOString()).toBe('2024-06-01T00:00:00.000Z');
    expect(msToDate(null)).toBeNull();
    expect(msToDate(undefined)).toBeNull();
    expect(msToDate('garbage')).toBeNull();
    expect(msToMinutes(5400000)).toBe(90);
    expect(msToMinutes(null)).toBe(0);
  });

  it('diffs snapshots field-by-field', () => {
    const a = {
      title: 'A',
      description: null,
      overallStatus: 'TODO',
      priority: 'NONE',
      startDate: null,
      dueDate: null,
      assigneeEmail: null,
      estimatedTotalMinutes: 0,
    };
    const b = { ...a, title: 'B', estimatedTotalMinutes: 30 };
    expect(diffSnapshots(a, b).map((d) => d.field).sort()).toEqual(['estimatedTotalMinutes', 'title']);
    expect(diffSnapshots(a, { ...a })).toEqual([]);
  });

  it('treats null and undefined as equal in diffs', () => {
    const a = {
      title: 'A',
      description: null,
      overallStatus: 'TODO',
      priority: 'NONE',
      startDate: null,
      dueDate: null,
      assigneeEmail: null,
      estimatedTotalMinutes: 0,
    };
    const b = { ...a, description: undefined as unknown as string | null };
    expect(diffSnapshots(a, b)).toEqual([]);
  });
});
