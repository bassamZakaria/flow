export interface AgentKey {
  uuid: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  revoked: boolean;
}

export interface Agent {
  uuid: string;
  name: string;
  email: string;
  keys: AgentKey[];
}

export interface CreatedAgent {
  agent: Agent;
  apiKey: string;
}

export interface CreatedAgentKey {
  key: AgentKey;
  apiKey: string;
}
