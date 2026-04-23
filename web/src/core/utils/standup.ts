import { StandupData, StandupMember, StandupViewMode } from '@/core/types/standup';
import { formatDuration } from '@/core/utils/formatters';

export function sortMembersAlpha<T extends { user: { firstName: string; lastName: string } }>(
  members: T[],
): T[] {
  return [...members].sort((a, b) => {
    const first = a.user.firstName.localeCompare(b.user.firstName, undefined, { sensitivity: 'base' });
    if (first !== 0) return first;
    return a.user.lastName.localeCompare(b.user.lastName, undefined, { sensitivity: 'base' });
  });
}

/** Step a YYYY-MM-DD date by N working days (Mon-Fri), skipping weekends. */
export function stepWorkingDay(date: string, direction: -1 | 1): string {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + direction);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + direction);
  }
  return d.toISOString().slice(0, 10);
}

const VIEW_KEY = 'standup.view';
const HISTORY_OPEN_KEY = 'standup.history.open';

export function loadViewPreference(): StandupViewMode {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    if (v === 'team' || v === 'focus' || v === 'blockers' || v === 'timeline' || v === 'compare') {
      return v;
    }
  } catch {
    // Ignore localStorage unavailable / parse errors.
  }
  return 'team';
}

export function saveViewPreference(view: StandupViewMode): void {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Ignore write failures (private mode, quota).
  }
}

export function loadHistoryOpen(): boolean {
  try {
    return localStorage.getItem(HISTORY_OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveHistoryOpen(open: boolean): void {
  try {
    localStorage.setItem(HISTORY_OPEN_KEY, open ? '1' : '0');
  } catch {
    // Ignore.
  }
}

function memberSummaryLines(m: StandupMember): string[] {
  const lines: string[] = [];
  lines.push(`*${m.user.firstName} ${m.user.lastName}* — ${formatDuration(m.totalMinutes)}`);
  if (m.suggestions.yesterday) {
    lines.push(`  _Yesterday:_`);
    for (const l of m.suggestions.yesterday.split('\n').filter(Boolean)) {
      lines.push(`  ${l}`);
    }
  }
  if (m.suggestions.today) {
    lines.push(`  _Today:_`);
    for (const l of m.suggestions.today.split('\n').filter(Boolean)) {
      lines.push(`  ${l}`);
    }
  }
  if (m.suggestions.blockers) {
    lines.push(`  _Blockers:_`);
    for (const l of m.suggestions.blockers.split('\n').filter(Boolean)) {
      lines.push(`  ${l}`);
    }
  }
  if (m.overdueTasks.length > 0) {
    lines.push(`  :rotating_light: Overdue (${m.overdueTasks.length}):`);
    for (const t of m.overdueTasks.slice(0, 5)) {
      lines.push(`  - ${t.projectKey}-${t.taskNumber} ${t.title}`);
    }
  }
  return lines;
}

export function toSlackMarkdown(report: StandupData, view: StandupViewMode): string {
  const header = `:pushpin: *Daily Standup — ${report.fullDate}*\n${report.totalMembers} people · ${formatDuration(report.totalMinutes)} logged · ${report.totalTasksCompleted} tasks done${report.totalOverdue > 0 ? ` · ${report.totalOverdue} overdue` : ''}`;

  if (view === 'blockers') {
    const overdueLines: string[] = [];
    const riskLines: string[] = [];
    const missingLines: string[] = [];

    for (const m of sortMembersAlpha(report.members)) {
      for (const t of m.overdueTasks) {
        overdueLines.push(`- *${m.user.firstName}* — ${t.projectKey}-${t.taskNumber} ${t.title} _(due ${new Date(t.dueDate).toLocaleDateString()})_`);
      }
      for (const t of m.todayTasks) {
        riskLines.push(`- *${m.user.firstName}* — ${t.projectKey}-${t.taskNumber} ${t.title}`);
      }
      for (const t of m.missingDataTasks.slice(0, 10)) {
        missingLines.push(`- *${m.user.firstName}* — ${t.title} _(${t.missing.join(', ')})_`);
      }
    }

    const sections: string[] = [header];
    if (overdueLines.length > 0) sections.push(`\n:red_circle: *Overdue (${overdueLines.length}):*\n${overdueLines.join('\n')}`);
    if (riskLines.length > 0) sections.push(`\n:warning: *Due today (${riskLines.length}):*\n${riskLines.join('\n')}`);
    if (missingLines.length > 0) sections.push(`\n:clipboard: *Missing data (${missingLines.length}):*\n${missingLines.join('\n')}`);
    if (overdueLines.length === 0 && riskLines.length === 0 && missingLines.length === 0) {
      sections.push(`\n:white_check_mark: No blockers or risks detected.`);
    }
    return sections.join('\n');
  }

  const body = sortMembersAlpha(report.members).map(memberSummaryLines).map((lines) => lines.join('\n')).join('\n\n');
  return `${header}\n\n${body}`;
}

export function toMarkdownFile(report: StandupData, view: StandupViewMode): string {
  const header = `# Daily Standup — ${report.fullDate}\n\n${report.totalMembers} people · ${formatDuration(report.totalMinutes)} logged · ${report.totalTasksCompleted} tasks done${report.totalOverdue > 0 ? ` · ${report.totalOverdue} overdue` : ''}\n`;

  if (view === 'blockers') {
    const lines: string[] = [header];
    lines.push(`## Overdue`);
    for (const m of sortMembersAlpha(report.members)) {
      for (const t of m.overdueTasks) {
        lines.push(`- **${m.user.firstName} ${m.user.lastName}** — \`${t.projectKey}-${t.taskNumber}\` ${t.title} _(due ${new Date(t.dueDate).toLocaleDateString()})_`);
      }
    }
    lines.push(`\n## Due today`);
    for (const m of sortMembersAlpha(report.members)) {
      for (const t of m.todayTasks) {
        lines.push(`- **${m.user.firstName} ${m.user.lastName}** — \`${t.projectKey}-${t.taskNumber}\` ${t.title}`);
      }
    }
    lines.push(`\n## Missing data`);
    for (const m of sortMembersAlpha(report.members)) {
      for (const t of m.missingDataTasks.slice(0, 10)) {
        lines.push(`- **${m.user.firstName} ${m.user.lastName}** — ${t.title} _(${t.missing.join(', ')})_`);
      }
    }
    return lines.join('\n');
  }

  const sections = sortMembersAlpha(report.members).map((m) => {
    const parts: string[] = [];
    parts.push(`## ${m.user.firstName} ${m.user.lastName} — ${formatDuration(m.totalMinutes)}`);
    if (m.suggestions.yesterday) parts.push(`**Yesterday:**\n${m.suggestions.yesterday}`);
    if (m.suggestions.today) parts.push(`**Today:**\n${m.suggestions.today}`);
    if (m.suggestions.blockers) parts.push(`**Blockers:**\n${m.suggestions.blockers}`);
    if (m.overdueTasks.length > 0) {
      parts.push(`**Overdue (${m.overdueTasks.length}):**\n${m.overdueTasks.map((t) => `- \`${t.projectKey}-${t.taskNumber}\` ${t.title}`).join('\n')}`);
    }
    return parts.join('\n\n');
  });

  return `${header}\n${sections.join('\n\n---\n\n')}`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/markdown'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea fallback.
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
