import { agingWipDefinition } from './aging-wip';
import { blockedTasksDefinition } from './blocked-tasks';
import { createdVsResolvedDefinition } from './created-vs-resolved';
import { dailyDwellDefinition } from './daily-dwell';
import { overdueTasksDefinition } from './overdue-tasks';
import { throughputDefinition } from './throughput';
import { workloadByAssigneeDefinition } from './workload-by-assignee';
import { ReportDefinition } from './types';

/**
 * Registered report definitions. Every report ships as one file in this folder
 * and is added to this array. Order here is the default catalog display order.
 */
export const REPORT_DEFINITIONS: ReportDefinition[] = [
  dailyDwellDefinition as ReportDefinition,
  overdueTasksDefinition as ReportDefinition,
  agingWipDefinition as ReportDefinition,
  blockedTasksDefinition as ReportDefinition,
  workloadByAssigneeDefinition as ReportDefinition,
  createdVsResolvedDefinition as ReportDefinition,
  throughputDefinition as ReportDefinition,
];
