import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ResourceAllowlistDomain } from '@/data-service/entities/workspace/resource-allowlist-domain.entity';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import type { AuthenticatedUser } from '@/apps/auth/current-user.decorator';

@Injectable()
export class AllowlistsService {
  constructor(
    @InjectRepository(ResourceAllowlistDomain)
    private readonly repo: Repository<ResourceAllowlistDomain>,
    private readonly audit: AuditService,
  ) {}

  async list(
    resourceType: AllowlistResourceType,
    resourceUuid: string,
  ): Promise<ResourceAllowlistDomain[]> {
    return this.repo.find({
      where: { resourceType, resourceUuid },
      order: { domain: 'ASC' },
    });
  }

  async add(
    resourceType: AllowlistResourceType,
    resourceUuid: string,
    domain: string,
  ): Promise<ResourceAllowlistDomain> {
    const normalized = domain.trim().toLowerCase();
    const existing = await this.repo.findOne({
      where: { resourceType, resourceUuid, domain: normalized },
    });
    if (existing) return existing;
    const saved = await this.repo.save(
      this.repo.create({ resourceType, resourceUuid, domain: normalized }),
    );
    await this.audit.log({
      action: AuditAction.AllowlistAdded,
      resourceType,
      resourceUuid,
      metadata: { domain: normalized },
    });
    return saved;
  }

  async remove(
    resourceType: AllowlistResourceType,
    resourceUuid: string,
    domainUuid: string,
  ): Promise<void> {
    const row = await this.repo.findOne({
      where: { uuid: domainUuid, resourceType, resourceUuid },
    });
    if (!row) ExceptionUtility.notFound('Allowlist domain', domainUuid);
    const domainName = row!.domain;
    await this.repo.remove(row!);
    await this.audit.log({
      action: AuditAction.AllowlistRemoved,
      resourceType,
      resourceUuid,
      metadata: { domain: domainName },
    });
  }

  /**
   * Returns true if the user with `email` is permitted to see/access the resource.
   * Empty allowlist => true (no restriction).
   */
  async isAllowed(
    resourceType: AllowlistResourceType,
    resourceUuid: string,
    email: string | undefined | null,
  ): Promise<boolean> {
    const rows = await this.repo.find({ where: { resourceType, resourceUuid } });
    if (rows.length === 0) return true;
    if (!email) return false;
    const domain = email.toLowerCase().split('@')[1];
    if (!domain) return false;
    return rows.some((r) => r.domain === domain);
  }

  /**
   * Bulk variant — returns a Set of resourceUuids the email can see.
   */
  async filterAllowedUuids(
    resourceType: AllowlistResourceType,
    resourceUuids: string[],
    email: string | undefined | null,
  ): Promise<Set<string>> {
    if (resourceUuids.length === 0) return new Set();
    const rows = await this.repo.find({ where: { resourceType, resourceUuid: In(resourceUuids) } });
    const byResource = new Map<string, string[]>();
    for (const row of rows) {
      if (!byResource.has(row.resourceUuid)) byResource.set(row.resourceUuid, []);
      byResource.get(row.resourceUuid)!.push(row.domain);
    }
    const callerDomain = email ? email.toLowerCase().split('@')[1] : null;
    const allowed = new Set<string>();
    for (const uuid of resourceUuids) {
      const domains = byResource.get(uuid);
      if (!domains || domains.length === 0) {
        allowed.add(uuid);
      } else if (callerDomain && domains.includes(callerDomain)) {
        allowed.add(uuid);
      }
    }
    return allowed;
  }

  async hiddenProjectIds(workspaceId: number, email: string | undefined | null): Promise<number[]> {
    const rows = (await this.repo.manager.query(
      `SELECT p.id, p.uuid, s.uuid AS space_uuid
         FROM project p LEFT JOIN space s ON s.id = p.space_id
        WHERE p.workspace_id = $1`,
      [workspaceId],
    )) as Array<{ id: number; uuid: string; space_uuid: string | null }>;
    const projectAllowed = await this.filterAllowedUuids(
      AllowlistResourceType.Project,
      rows.map((r) => r.uuid),
      email,
    );
    const spaceUuids = [...new Set(rows.map((r) => r.space_uuid).filter((u): u is string => !!u))];
    const spaceAllowed = await this.filterAllowedUuids(AllowlistResourceType.Space, spaceUuids, email);
    return rows
      .filter((r) => !projectAllowed.has(r.uuid) || (r.space_uuid !== null && !spaceAllowed.has(r.space_uuid)))
      .map((r) => r.id);
  }

  async hiddenProjectIdsFor(caller?: AuthenticatedUser): Promise<number[]> {
    if (!caller?.workspaceId) return [];
    if (caller.workspaceRole === WorkspaceRole.Owner || caller.workspaceRole === WorkspaceRole.Admin) return [];
    return this.hiddenProjectIds(caller.workspaceId, caller.email);
  }
}
