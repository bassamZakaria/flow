import { Controller, DefaultValuePipe, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { AuditService } from './audit.service';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { AuditAction } from '@/common/enums/audit-action.enum';

@Controller('workspaces/:workspaceUuid/audit-log')
export class AuditController {
  constructor(private readonly service: AuditService) {}

  @Get()
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.SettingsView)
  async list(
    @Param('workspaceUuid') workspaceUuid: string,
    @Query('actorUserUuid') actorUserUuid?: string,
    @Query('action') action?: AuditAction,
    @Query('resourceType') resourceType?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('pageSize', new DefaultValuePipe(25), ParseIntPipe) pageSize = 25,
  ) {
    const result = await this.service.query({
      workspaceUuid,
      actorUserUuid,
      action,
      resourceType,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      page,
      pageSize,
    });
    return {
      items: result.items.map(row => ({
        uuid: row.uuid,
        workspaceUuid: row.workspaceUuid,
        actorUserUuid: row.actorUserUuid,
        action: row.action,
        resourceType: row.resourceType,
        resourceUuid: row.resourceUuid,
        metadata: row.metadata ? safeParse(row.metadata) : null,
        ipAddress: row.ipAddress,
        userAgent: row.userAgent,
        createdAt: row.createdAt.toISOString(),
      })),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
    };
  }
}

function safeParse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}
