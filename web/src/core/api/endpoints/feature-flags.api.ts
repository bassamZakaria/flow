import { apiClient } from '../client';

export interface FeatureFlags {
  authEnabled: boolean;
  watchersEnabled: boolean;
  checklistsEnabled: boolean;
  attachmentsEnabled: boolean;
  reviewRoundsEnabled: boolean;
  ganttEnabled: boolean;
  schedulerEnabled: boolean;
  workloadEnabled: boolean;
  standupEnabled: boolean;
  timesheetsEnabled: boolean;
  squadsEnabled: boolean;
  hrEnabled: boolean;
  importEnabled: boolean;
  googleClientId?: string;
}

export const featureFlagsApi = {
  get: () => apiClient.get<FeatureFlags>('/feature-flags'),
};
