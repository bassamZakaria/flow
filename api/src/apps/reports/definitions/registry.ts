import { dailyDwellDefinition } from './daily-dwell';
import { ReportDefinition } from './types';

/**
 * Registered report definitions. Every report ships as one file in this folder
 * and is added to this array. Order here is the default catalog display order.
 */
export const REPORT_DEFINITIONS: ReportDefinition[] = [
  dailyDwellDefinition as ReportDefinition,
];
