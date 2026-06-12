/** Task summary returned by the `/pull-requests/lookup` reverse lookup —
 *  the Flow tasks already linked to a given `(repo, number)` PR. */
export interface LinkedTaskSummary {
  uuid: string;
  title: string;
  taskNumber: number;
  projectKey: string;
  projectUuid: string;
  type: string;
  overallStatus: string;
  priority: string;
}
