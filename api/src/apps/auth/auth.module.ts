import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiKey } from '@/data-service/entities/user/api-key.entity';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './jwt-auth.guard';
import { WorkspaceScopeGuard } from './workspace-scope.guard';
import { UsersModule } from '../users/users.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { InvitationsModule } from '../invitations/invitations.module';
import { AllowlistsModule } from '../allowlists/allowlists.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ApiKey]),
    UsersModule,
    PermissionsModule,
    InvitationsModule,
    AllowlistsModule,
    AuditModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, WorkspaceScopeGuard],
  exports: [AuthService, JwtAuthGuard, WorkspaceScopeGuard],
})
export class AuthModule {}
