import type { Task } from '@/core/types/domain';

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
}

const QUOTE_REQUIRED = /[",\n\r]/;

function csvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const str = typeof raw === 'string' ? raw : String(raw);
  if (QUOTE_REQUIRED.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const headerLine = columns.map((c) => csvCell(c.header)).join(',');
  const bodyLines = rows.map((row) =>
    columns.map((c) => csvCell(c.value(row))).join(','),
  );
  // Prepend BOM so Excel opens UTF-8 correctly.
  return '﻿' + [headerLine, ...bodyLines].join('\n');
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function fmtAssignees(task: Task): string {
  if (task.assignees && task.assignees.length > 0) {
    return task.assignees
      .map((u) => `${u.firstName} ${u.lastName}`.trim())
      .filter(Boolean)
      .join('; ');
  }
  if (task.assignee) {
    return `${task.assignee.firstName} ${task.assignee.lastName}`.trim();
  }
  return '';
}

function fmtMinutes(minutes: number | null | undefined): string {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins ? `${hours}h ${mins}m` : `${hours}h`;
}

export function defaultTaskCsvColumns(projectKey: string): CsvColumn<Task>[] {
  return [
    { header: 'Key', value: (t) => `${projectKey}-${t.taskNumber}` },
    { header: 'Title', value: (t) => t.title },
    { header: 'Type', value: (t) => t.type },
    { header: 'Status', value: (t) => t.overallStatus },
    { header: 'Phase', value: (t) => t.currentLifecycleStep?.phaseName ?? '' },
    { header: 'Step', value: (t) => t.currentLifecycleStep?.stepName ?? '' },
    { header: 'Priority', value: (t) => t.priority },
    { header: 'Assignees', value: fmtAssignees },
    { header: 'Due date', value: (t) => t.dueDate ?? '' },
    { header: 'Start date', value: (t) => t.startDate ?? '' },
    { header: 'Estimate', value: (t) => fmtMinutes(t.estimatedTotalMinutes) },
    { header: 'Tracked', value: (t) => fmtMinutes(t.actualTotalMinutes ?? null) },
    { header: 'Deployed version', value: (t) => t.deployedVersion ?? '' },
    { header: 'Deployed at', value: (t) => t.deployedAt ?? '' },
  ];
}

export function exportTasksAsCsv(filename: string, tasks: Task[], projectKey: string): void {
  const csv = buildCsv(tasks, defaultTaskCsvColumns(projectKey));
  downloadCsv(filename, csv);
}
