import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ClsModule } from 'nestjs-cls';

import { GlobalExceptionFilter } from '@/common/filters/global-exception.filter';
import { ResponseInterceptor } from '@/common/interceptors/response.interceptor';
import { clsConfig } from '@/config/cls.config';
import { buildTypeOrmOptions } from '@/config/typeorm.config';
import { DataServiceModule } from '@/data-service/data-service.module';

import { HealthModule } from '@/apps/health/health.module';
import { UsersModule } from '@/apps/users/users.module';
import { WorkspacesModule } from '@/apps/workspaces/workspaces.module';
import { ProjectsModule } from '@/apps/projects/projects.module';
import { SpacesModule } from '@/apps/spaces/spaces.module';
import { BoardsModule } from '@/apps/boards/boards.module';
import { TasksModule } from '@/apps/tasks/tasks.module';
import { PullRequestsModule } from '@/apps/pull-requests/pull-requests.module';
import { TimeTrackingModule } from '@/apps/time-tracking/time-tracking.module';
import { DemosModule } from '@/apps/demos/demos.module';
import { ActivityModule } from '@/apps/activity/activity.module';
import { ImportModule } from '@/apps/import/import.module';
import { SchedulingModule } from '@/apps/scheduling/scheduling.module';
import { AuthModule } from '@/apps/auth/auth.module';
import { StandupModule } from '@/apps/standup/standup.module';
import { SavedViewsModule } from '@/apps/saved-views/saved-views.module';
import { NotificationsModule } from '@/apps/notifications/notifications.module';
import { RemindersModule } from '@/apps/reminders/reminders.module';
import { SquadsModule } from '@/apps/squads/squads.module';
import { FeatureFlagsModule } from '@/apps/feature-flags/feature-flags.module';
import { HrModule } from '@/apps/hr/hr.module';
import { IntegrationsModule } from '@/apps/integrations/integrations.module';
import { PermissionsModule } from '@/apps/permissions/permissions.module';
import { MailModule } from '@/apps/mail/mail.module';
import { InvitationsModule } from '@/apps/invitations/invitations.module';
import { AllowlistsModule } from '@/apps/allowlists/allowlists.module';
import { AuditModule } from '@/apps/audit/audit.module';
import { AuditInterceptor } from '@/apps/audit/audit-interceptor';
import { WorkflowsModule } from '@/apps/workflows/workflows.module';
import { ReportsModule } from '@/apps/reports/reports.module';
import { JwtAuthGuard } from '@/apps/auth/jwt-auth.guard';
import { WorkspaceScopeGuard } from '@/apps/auth/workspace-scope.guard';
import { SystemAdminGuard } from '@/apps/auth/system-admin.guard';
import { SeederModule } from '@/database/seeder/seeder.module';

@Module({
  imports: [
    ClsModule.forRoot(clsConfig),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      // Default bucket: protects every endpoint. The SPA fires several ambient
      // polls per page nav (auth/me, notifications, unread-count, health,
      // running-timer, feature-flags), so this needs headroom for normal use.
      { name: 'default', ttl: 60_000, limit: 1200 },
      // Tighter bucket reserved for `@Throttle({ auth: {...} })` on auth + webhook routes.
      { name: 'auth', ttl: 60_000, limit: 10 },
    ]),
    TypeOrmModule.forRoot(buildTypeOrmOptions()),
    DataServiceModule,
    HealthModule,
    UsersModule,
    WorkspacesModule,
    ProjectsModule,
    SpacesModule,
    BoardsModule,
    TasksModule,
    PullRequestsModule,
    TimeTrackingModule,
    DemosModule,
    ActivityModule,
    ImportModule,
    SchedulingModule,
    AuthModule,
    StandupModule,
    SavedViewsModule,
    NotificationsModule,
    RemindersModule,
    SquadsModule,
    FeatureFlagsModule,
    IntegrationsModule,
    HrModule,
    PermissionsModule,
    MailModule,
    InvitationsModule,
    AllowlistsModule,
    AuditModule,
    WorkflowsModule,
    ReportsModule,
    SeederModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Guard ordering matters: JwtAuthGuard attaches req.user first, then
    // WorkspaceScopeGuard consumes it to enforce workspace membership.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: WorkspaceScopeGuard },
    { provide: APP_GUARD, useClass: SystemAdminGuard },
  ],
})
export class AppModule {}
