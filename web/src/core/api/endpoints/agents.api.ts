import { apiClient } from '@/core/api/client';
import type { Agent, AgentKey, CreatedAgent, CreatedAgentKey } from '@/core/types/agent';

export const agentsApi = {
  list: (ws: string) => apiClient.get<Agent[]>(`/workspaces/${ws}/agents`),
  create: (ws: string, name: string) =>
    apiClient.post<CreatedAgent>(`/workspaces/${ws}/agents`, { name }),
  createKey: (ws: string, agentUuid: string) =>
    apiClient.post<CreatedAgentKey>(`/workspaces/${ws}/agents/${agentUuid}/keys`, {}),
  revokeKey: (ws: string, agentUuid: string, keyUuid: string) =>
    apiClient.delete<AgentKey>(`/workspaces/${ws}/agents/${agentUuid}/keys/${keyUuid}`),
};
