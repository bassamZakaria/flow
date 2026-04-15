import { apiClient } from '../client';

export interface FeatureFlags {
  authEnabled: boolean;
  googleClientId?: string;
}

export const featureFlagsApi = {
  get: () => apiClient.get<FeatureFlags>('/feature-flags'),
};
