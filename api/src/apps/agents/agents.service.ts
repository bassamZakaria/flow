import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { User } from '@/data-service/entities/user/user.entity';
import { ApiKey } from '@/data-service/entities/user/api-key.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { AuditAction } from '@/common/enums/audit-action.enum';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { AuditService } from '@/apps/audit/audit.service';
import { API_KEY_PREFIX, hashApiKey } from '@/apps/auth/auth.service';

export interface AgentKeyView {
  uuid: string;
  name: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  revoked: boolean;
}

export interface AgentView {
  uuid: string;
  name: string;
  email: string;
  keys: AgentKeyView[];
}

@Injectable()
export class AgentsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ApiKey) private readonly apiKeys: Repository<ApiKey>,
    @InjectRepository(WorkspaceMember) private readonly members: Repository<WorkspaceMember>,
    private readonly audit: AuditService,
  ) {}

  async list(workspaceId: number): Promise<AgentView[]> {
    const rows = await this.members.find({
      where: { workspaceId, user: { isAgent: true } },
      relations: { user: true },
      order: { createdAt: 'ASC' },
    });
    const keys = await this.apiKeys.find({ where: { workspaceId }, order: { createdAt: 'ASC' } });
    return rows.map((m) => ({
      uuid: m.user.uuid,
      name: m.user.firstName,
      email: m.user.email,
      keys: keys.filter((k) => k.userId === m.userId).map(toKeyView),
    }));
  }

  async create(workspaceId: number, name: string, actorUuid?: string): Promise<{ agent: AgentView; apiKey: string }> {
    const plaintext = newPlaintextKey();
    const { user, key, workspace } = await this.dataSource.transaction(async (manager) => {
      const workspace = await manager.findOneByOrFail(Workspace, { id: workspaceId });
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent';
      const user = await manager.save(
        manager.create(User, {
          email: `${slug}-${randomBytes(4).toString('hex')}@agents.flow.local`,
          firstName: name,
          lastName: '',
          isAgent: true,
          isActive: true,
        }),
      );
      await manager.save(manager.create(WorkspaceMember, { workspaceId, userId: user.id, role: WorkspaceRole.Member }));
      const key = await manager.save(
        manager.create(ApiKey, { userId: user.id, workspaceId, name, keyHash: hashApiKey(plaintext) }),
      );
      return { user, key, workspace };
    });
    await this.audit.log({
      action: AuditAction.AgentCreated,
      workspaceUuid: workspace.uuid,
      actorUserUuid: actorUuid ?? null,
      resourceType: 'Agent',
      resourceUuid: user.uuid,
      metadata: { name },
    });
    return {
      agent: { uuid: user.uuid, name: user.firstName, email: user.email, keys: [toKeyView(key)] },
      apiKey: plaintext,
    };
  }

  async createKey(workspaceId: number, agentUuid: string, actorUuid?: string): Promise<{ key: AgentKeyView; apiKey: string }> {
    const member = await this.findAgentMember(workspaceId, agentUuid);
    const plaintext = newPlaintextKey();
    const key = await this.apiKeys.save(
      this.apiKeys.create({ userId: member.userId, workspaceId, name: member.user.firstName, keyHash: hashApiKey(plaintext) }),
    );
    await this.audit.log({
      action: AuditAction.AgentKeyCreated,
      workspaceUuid: member.workspace.uuid,
      actorUserUuid: actorUuid ?? null,
      resourceType: 'Agent',
      resourceUuid: agentUuid,
      metadata: { keyUuid: key.uuid },
    });
    return { key: toKeyView(key), apiKey: plaintext };
  }

  async revokeKey(workspaceId: number, agentUuid: string, keyUuid: string, actorUuid?: string): Promise<AgentKeyView> {
    const member = await this.findAgentMember(workspaceId, agentUuid);
    const key = await this.apiKeys.findOne({ where: { uuid: keyUuid, userId: member.userId, workspaceId } });
    if (!key) ExceptionUtility.notFound('API key', keyUuid);
    if (!key.revokedAt) {
      key.revokedAt = new Date();
      await this.apiKeys.save(key);
    }
    await this.audit.log({
      action: AuditAction.AgentKeyRevoked,
      workspaceUuid: member.workspace.uuid,
      actorUserUuid: actorUuid ?? null,
      resourceType: 'Agent',
      resourceUuid: agentUuid,
      metadata: { keyUuid },
    });
    return toKeyView(key);
  }

  private async findAgentMember(workspaceId: number, agentUuid: string): Promise<WorkspaceMember> {
    const member = await this.members.findOne({
      where: { workspaceId, user: { uuid: agentUuid, isAgent: true } },
      relations: { user: true, workspace: true },
    });
    if (!member) ExceptionUtility.notFound('Agent', agentUuid);
    return member;
  }
}

function newPlaintextKey(): string {
  return `${API_KEY_PREFIX}${randomBytes(32).toString('base64url')}`;
}

function toKeyView(key: ApiKey): AgentKeyView {
  return { uuid: key.uuid, name: key.name, createdAt: key.createdAt, lastUsedAt: key.lastUsedAt ?? null, revoked: !!key.revokedAt };
}
