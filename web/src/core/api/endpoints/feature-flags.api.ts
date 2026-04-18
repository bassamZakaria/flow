import { apiClient } from '../client';

export interface FeatureFlags {
  authEnabled: boolean;
  googleClientId?: string;
  watchersEnabled: boolean;
  checklistsEnabled: boolean;
}

export const featureFlagsApi = {
  get: () => apiClient.get<FeatureFlags>('/feature-flags'),
};
