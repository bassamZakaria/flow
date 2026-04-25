import { apiClient } from '../client';

export interface AuthUser {
  uuid: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
}

interface AuthResponse {
  token: string;
  user: AuthUser;
}

export const authApi = {
  loginWithGoogle: (idToken: string) =>
    apiClient.post<AuthResponse>('/auth/google', { idToken }),
  loginWithEmail: (email: string) =>
    apiClient.post<AuthResponse>('/auth/login', { email }),
  me: () => apiClient.get<{ user: AuthUser }>('/auth/me'),
  logout: () => apiClient.post<{ ok: boolean }>('/auth/logout', {}),
};
