import { ClickUpCsvParser } from './clickup-csv.parser';

describe('ClickUpCsvParser', () => {
  const parser = new ClickUpCsvParser();
  const parse = (csv: string) => parser.parse(Buffer.from(csv, 'utf8'));

  it('synthesizes one project per distinct List so tasks resolve a project', () => {
    const csv = [
      'Task ID,Task Name,Status,List',
      'a1,First task,open,Sprint 1',
      'a2,Second task,open,Sprint 1',
      'b1,Third task,done,Sprint 2',
    ].join('\n');

    const { projects, tasks } = parse(csv);

    expect(tasks).toHaveLength(3);
    // Two distinct Lists → two synthesized projects, keyed by the List value.
    expect(projects).toHaveLength(2);
    expect(projects?.map((p) => p.id).sort()).toEqual(['Sprint 1', 'Sprint 2']);
    // Each project is named after its List and pinned to the caller's workspace.
    expect(projects?.every((p) => p.workspaceId === '__default__')).toBe(true);
    expect(projects?.find((p) => p.id === 'Sprint 1')?.name).toBe('Sprint 1');
    // Tasks point at the synthesized project id.
    expect(tasks?.find((t) => t.id === 'a1')?.projectId).toBe('Sprint 1');
    expect(tasks?.find((t) => t.id === 'b1')?.projectId).toBe('Sprint 2');
  });

  it('treats a blank List cell as the "unknown" bucket', () => {
    const csv = ['Task ID,Task Name,List', 'a1,No list task,   '].join('\n');

    const { projects, tasks } = parse(csv);

    expect(tasks?.[0]?.projectId).toBe('unknown');
    expect(projects).toHaveLength(1);
    expect(projects?.[0]?.id).toBe('unknown');
    expect(projects?.[0]?.name).toBe('Imported from ClickUp');
  });

  it('bounds the synthesized project id to the external_id column width (64)', () => {
    const longList = 'L'.repeat(200);
    const csv = ['Task ID,Task Name,List', `a1,Task,${longList}`].join('\n');

    const { projects, tasks } = parse(csv);

    expect(tasks?.[0]?.projectId.length).toBe(64);
    expect(projects?.[0]?.id.length).toBe(64);
    // task and project agree on the same (bounded) key so the mapper resolves it.
    expect(tasks?.[0]?.projectId).toBe(projects?.[0]?.id);
  });

  it('normalizes type and priority, and ignores rows missing id or name', () => {
    const csv = [
      'Task ID,Task Name,Task Type,Priority,List',
      'a1,A bug,Bug,Urgent,L',
      ',No id,Task,Low,L',
      'a3,,Task,Low,L',
    ].join('\n');

    const { tasks } = parse(csv);

    expect(tasks).toHaveLength(1);
    expect(tasks?.[0]?.type).toBe('BUG');
    expect(tasks?.[0]?.priority).toBe('URGENT');
  });
});
