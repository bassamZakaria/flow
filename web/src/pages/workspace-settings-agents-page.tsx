import { useState } from 'react';
import { useAuth } from '@/core/hooks/use-auth';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import {
  useAgents,
  useCreateAgent,
  useCreateAgentKey,
  useRevokeAgentKey,
} from '@/core/hooks/use-agents';
import { PermissionKey } from '@/core/types/permission';
import { API_BASE_URL } from '@/core/api/client';
import { copyToClipboard } from '@/core/utils/standup';
import type { Agent } from '@/core/types/agent';
import { Badge, Button, Card, EmptyState, Input, Skeleton, Spinner } from '@/ui/primitives';
import { useConfirm } from '@/ui/composites/shared/confirm-dialog';

interface RevealedKey {
  agentName: string;
  apiKey: string;
}

function errorMessage(err: unknown): string | null {
  if (!err) return null;
  return err instanceof Error ? err.message : 'Something went wrong';
}

function mcpConfig(apiKey: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        flow: {
          command: 'node',
          args: ['<path-to-repo>/mcp/dist/index.js'],
          env: { FLOW_API_URL: API_BASE_URL, FLOW_API_KEY: apiKey },
        },
      },
    },
    null,
    2,
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        className="whitespace-nowrap shrink-0"
        aria-label={label}
        onClick={() => {
          void copyToClipboard(text).then((ok) => {
            setCopied(ok);
            setFailed(!ok);
          });
        }}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
      {failed && <span className="text-xs text-red-600 dark:text-red-400">Couldn't copy. Select the text and copy it manually.</span>}
    </div>
  );
}

function KeyCallout({ revealed, onDismiss }: { revealed: RevealedKey; onDismiss: () => void }) {
  return (
    <Card className="space-y-3 border-amber-300 p-4 dark:border-amber-500/40" role="status">
      <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
        Copy it now — it won't be shown again
      </p>
      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
        API key for {revealed.agentName}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code
          data-testid="agent-api-key"
          className="min-w-0 flex-1 truncate rounded bg-slate-100 px-2 py-1.5 text-xs dark:bg-slate-800"
        >
          {revealed.apiKey}
        </code>
        <CopyButton text={revealed.apiKey} label="Copy API key" />
      </div>
      <div className="space-y-1">
        <p className="text-xs text-slate-500 dark:text-slate-400">MCP config</p>
        <pre className="overflow-x-auto rounded bg-slate-100 p-2 text-xs dark:bg-slate-800">
          {mcpConfig(revealed.apiKey)}
        </pre>
        <CopyButton text={mcpConfig(revealed.apiKey)} label="Copy MCP config" />
      </div>
      <Button
        variant="secondary"
        className="whitespace-nowrap shrink-0"
        onClick={onDismiss}
        aria-label="Dismiss API key"
      >
        Done
      </Button>
    </Card>
  );
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString();
}

interface AgentRowProps {
  agent: Agent;
  isRotating: boolean;
  revokingKeyUuid: string | null;
  onNewKey: (agent: Agent) => void;
  onRevoke: (agent: Agent, keyUuid: string) => void;
}

function AgentRow({ agent, isRotating, revokingKeyUuid, onNewKey, onRevoke }: AgentRowProps) {
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{agent.name}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{agent.email}</p>
        </div>
        <Button
          variant="secondary"
          className="whitespace-nowrap shrink-0"
          disabled={isRotating}
          onClick={() => onNewKey(agent)}
          aria-label={`New key for ${agent.name}`}
        >
          {isRotating ? <Spinner /> : null}
          New key
        </Button>
      </div>
      <ul className="space-y-2">
        {agent.keys.map((key) => (
          <li key={key.uuid} className="flex flex-wrap items-center gap-2 text-xs">
            <span className="min-w-0 flex-1 truncate">
              <span className="text-slate-600 dark:text-slate-300">
                Created {formatDate(key.createdAt)}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {' · '}
                {key.lastUsedAt ? `Last used ${formatDate(key.lastUsedAt)}` : 'Never used'}
              </span>
            </span>
            {key.revoked ? (
              <Badge tone="text-red-600" className="shrink-0">
                Revoked
              </Badge>
            ) : (
              <Button
                variant="danger"
                className="whitespace-nowrap shrink-0"
                disabled={revokingKeyUuid === key.uuid}
                onClick={() => onRevoke(agent, key.uuid)}
                aria-label={`Revoke key created ${formatDate(key.createdAt)}`}
              >
                Revoke
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function WorkspaceSettingsAgentsPage() {
  const { user } = useAuth();
  const { workspace } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = members?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const confirm = useConfirm();
  const { data: agents, isLoading, error } = useAgents(workspace?.uuid);
  const wsUuid = workspace?.uuid ?? '';
  const create = useCreateAgent(wsUuid);
  const rotate = useCreateAgentKey(wsUuid);
  const revoke = useRevokeAgentKey(wsUuid);
  const [name, setName] = useState('');
  const [revealed, setRevealed] = useState<RevealedKey | null>(null);

  if (!workspace) return null;
  if (!can(PermissionKey.SettingsView)) {
    return (
      <div className="p-6">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          You don't have permission to view workspace settings.
        </p>
      </div>
    );
  }

  const handleNewKey = (agent: Agent) => {
    if (rotate.isPending) return;
    rotate.mutate(agent.uuid, {
      onSuccess: (res) => setRevealed({ agentName: agent.name, apiKey: res.apiKey }),
    });
  };

  const handleRevoke = async (agent: Agent, keyUuid: string) => {
    if (revoke.isPending) return;
    const ok = await confirm({
      title: 'Revoke this key?',
      message: `Tools using this key for ${agent.name} will stop working immediately.`,
      confirmLabel: 'Revoke',
      danger: true,
    });
    if (ok) revoke.mutate({ agentUuid: agent.uuid, keyUuid });
  };

  const actionError = errorMessage(create.error) ?? errorMessage(rotate.error) ?? errorMessage(revoke.error);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">Agents</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Agents are accounts for AI tools like Claude Code. They act through Flow's MCP server
          with Member permissions. See <code>docs/mcp.md</code> for setup.
        </p>
      </header>

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = name.trim();
          if (!trimmed || create.isPending) return;
          create.mutate(trimmed, {
            onSuccess: (res) => {
              setName('');
              setRevealed({ agentName: res.agent.name, apiKey: res.apiKey });
            },
          });
        }}
      >
        <div className="min-w-0 flex-1">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Agent name, e.g. Claude Code"
            aria-label="Agent name"
          />
        </div>
        <Button
          type="submit"
          className="whitespace-nowrap shrink-0"
          disabled={create.isPending || !name.trim()}
        >
          {create.isPending ? <Spinner /> : null}
          Create agent
        </Button>
      </form>

      {actionError && <p className="text-sm text-red-600 dark:text-red-400">{actionError}</p>}
      {revealed && <KeyCallout key={revealed.apiKey} revealed={revealed} onDismiss={() => setRevealed(null)} />}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{errorMessage(error)}</p>
      ) : !agents || agents.length === 0 ? (
        <EmptyState
          icon="Bot"
          title="No agents yet"
          description="Create an agent to give an AI tool its own API key."
        />
      ) : (
        <div className="space-y-3">
          {agents.map((agent) => (
            <AgentRow
              key={agent.uuid}
              agent={agent}
              isRotating={rotate.isPending && rotate.variables === agent.uuid}
              revokingKeyUuid={revoke.isPending ? (revoke.variables?.keyUuid ?? null) : null}
              onNewKey={handleNewKey}
              onRevoke={handleRevoke}
            />
          ))}
        </div>
      )}
    </div>
  );
}
