import {
  deriveTaskType,
  diffSnapshots,
  formatCustomFieldValue,
  mapClickupCustomFields,
  mapClickupPriority,
  mapClickupStatus,
  msToDate,
  msToMinutes,
} from '@/apps/clickup-sync/clickup-sync.utils';
import { TaskOverallStatus, TaskPriority, TaskType } from '@/common/enums/domain.enums';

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

  describe('deriveTaskType', () => {
    it('marks a task with children as EPIC', () => {
      expect(deriveTaskType({ id: 'p', name: 'Parent' }, new Set(['p']))).toBe(TaskType.Epic);
    });
    it('detects bugs by name', () => {
      expect(deriveTaskType({ id: 'b', name: 'Login bug on iOS' }, new Set())).toBe(TaskType.Bug);
      expect(deriveTaskType({ id: 'b', name: 'Fix [Bug] crash' }, new Set())).toBe(TaskType.Bug);
    });
    it('defaults to TASK', () => {
      expect(deriveTaskType({ id: 't', name: 'Write docs' }, new Set())).toBe(TaskType.Task);
    });
    it('EPIC wins over bug-name when it has children', () => {
      expect(deriveTaskType({ id: 'p', name: 'Bug triage' }, new Set(['p']))).toBe(TaskType.Epic);
    });
  });

  describe('formatCustomFieldValue', () => {
    it('formats a drop_down by option name', () => {
      expect(
        formatCustomFieldValue({
          id: '1',
          name: 'Stage',
          type: 'drop_down',
          value: 1,
          type_config: { options: [{ id: 'a', name: 'Alpha', orderindex: 0 }, { id: 'b', name: 'Beta', orderindex: 1 }] },
        }),
      ).toBe('Beta');
    });
    it('formats labels (multi-select) joined', () => {
      expect(
        formatCustomFieldValue({
          id: '2',
          name: 'Tags',
          type: 'labels',
          value: ['x', 'y'],
          type_config: { options: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }, { id: 'z', label: 'Z' }] },
        }),
      ).toBe('X, Y');
    });
    it('formats a date from ms epoch', () => {
      expect(formatCustomFieldValue({ id: '3', name: 'Go live', type: 'date', value: '1717200000000' }))
        .toBe('2024-06-01');
    });
    it('formats checkbox and number and text', () => {
      expect(formatCustomFieldValue({ id: '4', name: 'Done?', type: 'checkbox', value: 'true' })).toBe('Yes');
      expect(formatCustomFieldValue({ id: '5', name: 'Count', type: 'number', value: 42 })).toBe('42');
      expect(formatCustomFieldValue({ id: '6', name: 'Note', type: 'short_text', value: 'hi' })).toBe('hi');
    });
    it('returns null for empty values', () => {
      expect(formatCustomFieldValue({ id: '7', name: 'Empty', type: 'short_text', value: '' })).toBeNull();
      expect(formatCustomFieldValue({ id: '8', name: 'None', type: 'number', value: undefined })).toBeNull();
    });

    it('unwraps formula fields and never emits [object Object]', () => {
      expect(
        formatCustomFieldValue({ id: '9', name: 'Diff', type: 'formula', value: { value: '3', calculation_state: 'ready' } }),
      ).toBe('3');
      expect(formatCustomFieldValue({ id: '10', name: 'Diff', type: 'formula', value: 5 })).toBe('5');
      expect(formatCustomFieldValue({ id: '11', name: 'Diff', type: 'formula', value: { value: null } })).toBeNull();
      expect(formatCustomFieldValue({ id: '12', name: 'Diff', type: 'formula', value: {} })).toBeNull();
      expect(
        formatCustomFieldValue({ id: '13', name: 'Weird', type: 'unknown_type', value: { value: 'inner' } }),
      ).toBe('inner');
    });
  });

  it('mapClickupCustomFields keeps only fields with values', () => {
    const out = mapClickupCustomFields([
      { id: '1', name: 'Stage', type: 'short_text', value: 'Design' },
      { id: '2', name: 'Empty', type: 'short_text', value: '' },
    ]);
    expect(out).toEqual([{ name: 'Stage', value: 'Design' }]);
  });
});
