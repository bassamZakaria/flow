import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './jwt-auth.guard';
import { WorkspaceScopeGuard } from './workspace-scope.guard';
import { UsersModule } from '../users/users.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { InvitationsModule } from '../invitations/invitations.module';
import { AllowlistsModule } from '../allowlists/allowlists.module';
import { AuditModule } from '../audit/audit.module';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { WorkspaceInvitation } from '@/data-service/entities/workspace/workspace-invitation.entity';

@Module({
  imports: [
    UsersModule,
    PermissionsModule,
    InvitationsModule,
    AllowlistsModule,
    AuditModule,
    TypeOrmModule.forFeature([Workspace, WorkspaceMember, WorkspaceInvitation]),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, WorkspaceScopeGuard],
  exports: [AuthService, JwtAuthGuard, WorkspaceScopeGuard],
})
export class AuthModule {}
