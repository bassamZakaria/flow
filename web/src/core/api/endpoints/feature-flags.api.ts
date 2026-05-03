import { apiClient } from '../client';

export interface FeatureFlags {
  watchersEnabled: boolean;
  checklistsEnabled: boolean;
  attachmentsEnabled: boolean;
  ganttEnabled: boolean;
  schedulerEnabled: boolean;
  workloadEnabled: boolean;
  standupEnabled: boolean;
  timesheetsEnabled: boolean;
  squadsEnabled: boolean;
  hrEnabled: boolean;
  importEnabled: boolean;
  reportsEnabled: boolean;
  googleClientId?: string;
}

export const featureFlagsApi = {
  get: () => apiClient.get<FeatureFlags>('/feature-flags'),
};
