import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './jwt-auth.guard';
import { WorkspaceScopeGuard } from './workspace-scope.guard';
import { UsersModule } from '../users/users.module';
import { PermissionsModule } from '../permissions/permissions.module';

@Module({
  imports: [UsersModule, PermissionsModule],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, WorkspaceScopeGuard],
  exports: [AuthService, JwtAuthGuard, WorkspaceScopeGuard],
})
export class AuthModule {}
