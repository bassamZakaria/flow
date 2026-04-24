import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RolePermission } from '@/data-service/entities/workspace/role-permission.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionKey } from '@/common/enums/permission.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { buildDefaultRows, STORED_ROLES } from './permission-defaults';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';

export interface MatrixRow {
  role: WorkspaceRole;
  permissionKey: PermissionKey;
  enabled: boolean;
}

@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(RolePermission) private readonly repo: Repository<RolePermission>,
    @InjectRepository(Workspace) private readonly workspaces: Repository<Workspace>,
    private readonly audit: AuditService,
  ) {}

  async seedDefaults(workspaceId: number): Promise<void> {
    const rows = buildDefaultRows(workspaceId);
    await this.repo
      .createQueryBuilder()
      .insert()
      .values(rows)
      .orIgnore()
      .execute();
  }

  async getMatrix(workspaceUuid: string): Promise<MatrixRow[]> {
    const ws = await this.workspaces.findOne({ where: { uuid: workspaceUuid } });
    if (!ws) ExceptionUtility.notFound('Workspace', workspaceUuid);
    const rows = await this.repo.find({ where: { workspaceId: ws!.id } });
    return rows.map(r => ({ role: r.role, permissionKey: r.permissionKey, enabled: !!r.enabled }));
  }

  async updateMatrix(
    workspaceUuid: string,
    updates: ReadonlyArray<MatrixRow>,
  ): Promise<MatrixRow[]> {
    const ws = await this.workspaces.findOne({ where: { uuid: workspaceUuid } });
    if (!ws) ExceptionUtility.notFound('Workspace', workspaceUuid);
    for (const u of updates) {
      if (!STORED_ROLES.includes(u.role)) {
        ExceptionUtility.badRequest(`Cannot update role ${u.role} (Owner is always allowed)`);
      }
    }
    await this.repo
      .createQueryBuilder()
      .insert()
      .values(
        updates.map(u => ({
          workspaceId: ws!.id,
          role: u.role,
          permissionKey: u.permissionKey,
          enabled: u.enabled,
        })),
      )
      .orUpdate(['enabled'], ['workspace_id', 'role', 'permission_key'])
      .execute();
    await this.audit.log({
      action: AuditAction.PermissionUpdated,
      workspaceUuid: ws!.uuid,
      resourceType: 'Permission',
      metadata: { updates: updates.map(u => ({ role: u.role, permissionKey: u.permissionKey, enabled: u.enabled })) },
    });
    return this.getMatrix(workspaceUuid);
  }

  async can(
    workspaceUuid: string,
    role: WorkspaceRole,
    key: PermissionKey,
  ): Promise<boolean> {
    if (role === WorkspaceRole.Owner) return true;
    const ws = await this.workspaces.findOne({ where: { uuid: workspaceUuid } });
    if (!ws) return false;
    const row = await this.repo.findOne({
      where: { workspaceId: ws.id, role, permissionKey: key },
    });
    return !!row?.enabled;
  }

  async canByWorkspaceId(
    workspaceId: number,
    role: WorkspaceRole,
    key: PermissionKey,
  ): Promise<boolean> {
    if (role === WorkspaceRole.Owner) return true;
    const row = await this.repo.findOne({ where: { workspaceId, role, permissionKey: key } });
    return !!row?.enabled;
  }
}
