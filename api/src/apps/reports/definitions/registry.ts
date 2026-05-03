import { ReportDefinition } from './types';

/**
 * Registered report definitions. Every report ships as one file in this folder
 * and is added to this array. Order here is the default catalog display order.
 *
 * PR-B keeps this empty — the engine endpoints, page shell, and saved-report CRUD
 * all work with zero registered reports. PR-C registers `daily-dwell` as the first
 * concrete report.
 */
export const REPORT_DEFINITIONS: ReportDefinition[] = [];
