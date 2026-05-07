import { registerReportView } from './view-registry';
import { DailyDwellView } from './views/daily-dwell-view';
import { SeriesView } from './views/series-view';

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
registerReportView('created-vs-resolved', SeriesView);
registerReportView('throughput', SeriesView);
registerReportView('lead-time', SeriesView);
registerReportView('bug-trends', SeriesView);
registerReportView('pr-throughput', SeriesView);
registerReportView('cumulative-flow', SeriesView);
registerReportView('burnup', SeriesView);

export {};
