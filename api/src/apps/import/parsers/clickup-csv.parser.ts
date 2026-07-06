import { parse } from 'csv-parse/sync';
import {
  ClickUpImportPayload,
  ClickUpImportProject,
  ClickUpImportTask,
} from '../types/clickup-import.types';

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
        // Bound to project.external_id's varchar(64); treat a blank List cell as
        // the "unknown" bucket (?? alone wouldn't fall through on an empty string).
        projectId: (opts.projectId ?? (r['list']?.trim() || 'unknown')).slice(0, 64),
        parentId: r['parent id'] || undefined,
        title: r['task name'],
        description: r['description'] || undefined,
        type: this.normalizeType(r['task type']),
        priority: this.normalizePriority(r['priority']),
        status: r['status'] || undefined,
        dueDate: r['due date'] || undefined,
        startDate: r['start date'] || undefined,
      }));

    // The CSV has no projects table — synthesize one project per distinct List
    // (the task's projectId), keyed by that same value so re-imports upsert the
    // same project. Without this, every task fails "references unknown project".
    const projects: ClickUpImportProject[] = [
      ...new Set(tasks.map((t) => t.projectId)),
    ].map((id) => ({
      id,
      workspaceId: '__default__',
      name: id === 'unknown' ? 'Imported from ClickUp' : id,
    }));

    return { projects, tasks };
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
