import { agingWipDefinition } from './aging-wip';
import { blockedTasksDefinition } from './blocked-tasks';
import { bugTrendsDefinition } from './bug-trends';
import { burnupDefinition } from './burnup';
import { createdVsResolvedDefinition } from './created-vs-resolved';
import { cumulativeFlowDefinition } from './cumulative-flow';
import { cycleTimeDefinition } from './cycle-time';
import { dailyDwellDefinition } from './daily-dwell';
import { estimateAccuracyDefinition } from './estimate-accuracy';
import { flowEfficiencyDefinition } from './flow-efficiency';
import { leadTimeDefinition } from './lead-time';
import { overdueTasksDefinition } from './overdue-tasks';
import { prAgingDefinition } from './pr-aging';
import { prReviewTimeDefinition } from './pr-review-time';
import { prThroughputDefinition } from './pr-throughput';
import { recentActivityDefinition } from './recent-activity';
import { standupDigestDefinition } from './standup-digest';
import { statusDistributionDefinition } from './status-distribution';
import { tasksByPriorityDefinition } from './tasks-by-priority';
import { throughputDefinition } from './throughput';
import { timeInStatusDefinition } from './time-in-status';
import { timeTrackedSummaryDefinition } from './time-tracked-summary';
import { workloadByAssigneeDefinition } from './workload-by-assignee';
import { ReportDefinition } from './types';

/**
 * Registered report definitions. Every report ships as one file in this folder
 * and is added to this array. Order here is the default catalog display order.
 */
export const REPORT_DEFINITIONS: ReportDefinition[] = [
  // Tier 1 — flow snapshots
  dailyDwellDefinition as ReportDefinition,
  overdueTasksDefinition as ReportDefinition,
  agingWipDefinition as ReportDefinition,
  blockedTasksDefinition as ReportDefinition,
  workloadByAssigneeDefinition as ReportDefinition,
  createdVsResolvedDefinition as ReportDefinition,
  throughputDefinition as ReportDefinition,
  // Tier 2 — cycle / PR / people
  cycleTimeDefinition as ReportDefinition,
  leadTimeDefinition as ReportDefinition,
  timeInStatusDefinition as ReportDefinition,
  prAgingDefinition as ReportDefinition,
  prReviewTimeDefinition as ReportDefinition,
  bugTrendsDefinition as ReportDefinition,
  standupDigestDefinition as ReportDefinition,
  // Tier 3 (sprint-free subset) — historical flow analytics
  cumulativeFlowDefinition as ReportDefinition,
  burnupDefinition as ReportDefinition,
  estimateAccuracyDefinition as ReportDefinition,
  // Tier 4 — polish
  tasksByPriorityDefinition as ReportDefinition,
  statusDistributionDefinition as ReportDefinition,
  recentActivityDefinition as ReportDefinition,
  timeTrackedSummaryDefinition as ReportDefinition,
  prThroughputDefinition as ReportDefinition,
  flowEfficiencyDefinition as ReportDefinition,
];
