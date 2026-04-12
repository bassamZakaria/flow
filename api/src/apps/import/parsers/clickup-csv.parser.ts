import { parse } from 'csv-parse/sync';
import { ClickUpImportPayload, ClickUpImportTask } from '../types/clickup-import.types';

/**
 * Parse a ClickUp CSV export (tasks only — CSV export is lossy; use JSON
 * for full fidelity). Expected columns (case-insensitive, any order):
 *   Task ID, Task Name, Status, Priority, List, Tags, Description,
 *   Assignees, Due Date, Start Date, Task Type, Parent ID
 *
 * The first row is the header. Unknown columns are ignored.
 */
export class ClickUpCsvParser {
  parse(
    buffer: Buffer,
    opts: { projectId?: string } = {},
  ): ClickUpImportPayload {
    const rows = parse(buffer, {
      columns: (header: string[]) => header.map((h) => h.trim().toLowerCase()),
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];

    const tasks: ClickUpImportTask[] = rows
      .filter((r) => r['task id'] && r['task name'])
      .map((r) => ({
        id: r['task id'],
        projectId: opts.projectId ?? r['list'] ?? 'unknown',
        parentId: r['parent id'] || undefined,
        title: r['task name'],
        description: r['description'] || undefined,
        type: this.normalizeType(r['task type']),
        priority: this.normalizePriority(r['priority']),
        status: r['status'] || undefined,
        dueDate: r['due date'] || undefined,
        startDate: r['start date'] || undefined,
        labelIds: (r['tags'] ?? '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      }));

    return { tasks };
  }

  private normalizeType(raw?: string): 'TASK' | 'BUG' | 'EPIC' | undefined {
    if (!raw) return undefined;
    const t = raw.toLowerCase();
    if (t.includes('bug')) return 'BUG';
    if (t.includes('epic')) return 'EPIC';
    return 'TASK';
  }

  private normalizePriority(raw?: string): 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE' | undefined {
    if (!raw) return undefined;
    const p = raw.toLowerCase();
    if (p.includes('urgent')) return 'URGENT';
    if (p.includes('high')) return 'HIGH';
    if (p.includes('medium') || p.includes('normal')) return 'MEDIUM';
    if (p.includes('low')) return 'LOW';
    return 'NONE';
  }
}
