import { registerReportView } from './view-registry';
import { DailyDwellView } from './views/daily-dwell-view';

/**
 * Register per-key result-view components.
 *
 * Adding a new report? Import its view here and call `registerReportView(key, View)`.
 * Reports without a custom view fall back to `GenericTableView`.
 *
 * This module is imported once from the reports page so the side-effect runs
 * before any result is rendered.
 */
registerReportView('daily-dwell', DailyDwellView);

export {};
