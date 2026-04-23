export interface FlagMeta {
  key: string;
  envVar: keyof import('@/environments').Environment & `FEATURE_${string}_ENABLED`;
  defaultValue: boolean;
  description: string;
}

export const FLAG_CATALOGUE: readonly FlagMeta[] = [
  { key: 'authEnabled',         envVar: 'FEATURE_AUTH_ENABLED',          defaultValue: false, description: 'Require Google OAuth + JWT on API requests' },
  { key: 'watchersEnabled',     envVar: 'FEATURE_WATCHERS_ENABLED',      defaultValue: true, description: 'Show the Watchers section on task detail' },
  { key: 'checklistsEnabled',   envVar: 'FEATURE_CHECKLISTS_ENABLED',    defaultValue: true, description: 'Show the Checklists section on task detail' },
  { key: 'attachmentsEnabled',  envVar: 'FEATURE_ATTACHMENTS_ENABLED',   defaultValue: true, description: 'Show the Attachments section on task detail (UI not yet built)' },
  { key: 'reviewRoundsEnabled', envVar: 'FEATURE_REVIEW_ROUNDS_ENABLED', defaultValue: true, description: 'Show review-round controls on lifecycle review steps (UI not yet built)' },
  { key: 'ganttEnabled',        envVar: 'FEATURE_GANTT_ENABLED',         defaultValue: true, description: 'Expose the Gantt route, sidebar link, and quick-nav button' },
  { key: 'schedulerEnabled',    envVar: 'FEATURE_SCHEDULER_ENABLED',     defaultValue: true, description: 'Show the "Run scheduler" button on the Gantt page (backend currently stubbed)' },
  { key: 'workloadEnabled',     envVar: 'FEATURE_WORKLOAD_ENABLED',      defaultValue: true, description: 'Expose the Workload route and sidebar link' },
  { key: 'standupEnabled',      envVar: 'FEATURE_STANDUP_ENABLED',       defaultValue: true, description: 'Expose the Standup route and sidebar link' },
  { key: 'timesheetsEnabled',   envVar: 'FEATURE_TIMESHEETS_ENABLED',    defaultValue: true, description: 'Expose the Timesheets route and sidebar link' },
  { key: 'squadsEnabled',       envVar: 'FEATURE_SQUADS_ENABLED',        defaultValue: true, description: 'Expose the Squads route and sidebar link' },
  { key: 'hrEnabled',           envVar: 'FEATURE_HR_ENABLED',            defaultValue: true, description: 'Expose HR requests + calendar routes and dashboard HR widgets' },
  { key: 'importEnabled',       envVar: 'FEATURE_IMPORT_ENABLED',        defaultValue: true, description: 'Expose the ClickUp import route and sidebar link' },
];
