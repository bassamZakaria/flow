import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Space } from '@/data-service/entities/space.entity';
import { WorkspaceInvitation } from '@/data-service/entities/workspace/workspace-invitation.entity';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';
import { UsersModule } from '../users/users.module';
import { PermissionsModule } from '@/apps/permissions/permissions.module';

@Module({
  imports: [TypeOrmModule.forFeature([Workspace, WorkspaceMember, Space, WorkspaceInvitation]), UsersModule, PermissionsModule],
  controllers: [WorkspacesController],
  providers: [WorkspacesService],
  exports: [WorkspacesService],
})
export class WorkspacesModule {}
