import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { INestApplication, ModuleMetadata, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClsModule } from 'nestjs-cls';
import { assertSafeTestDatabaseUrl } from './test-data-source';
import { JwtAuthGuard } from '@/apps/auth/jwt-auth.guard';
import { WorkspaceScopeGuard } from '@/apps/auth/workspace-scope.guard';
import { SystemAdminGuard } from '@/apps/auth/system-admin.guard';
import { __resetEnvCacheForTests } from '@/environments';

import { GlobalExceptionFilter } from '@/common/filters/global-exception.filter';
import { ResponseInterceptor } from '@/common/interceptors/response.interceptor';
import { clsConfig } from '@/config/cls.config';
import { SnakeNamingStrategy } from '@/config/typeorm-naming-strategy';

import { HealthModule } from '@/apps/health/health.module';
import { UsersModule } from '@/apps/users/users.module';
import { WorkspacesModule } from '@/apps/workspaces/workspaces.module';
import { ProjectsModule } from '@/apps/projects/projects.module';
import { BoardsModule } from '@/apps/boards/boards.module';
import { TasksModule } from '@/apps/tasks/tasks.module';
import { TimeTrackingModule } from '@/apps/time-tracking/time-tracking.module';
import { ActivityModule } from '@/apps/activity/activity.module';
import { SpacesModule } from '@/apps/spaces/spaces.module';
import { SquadsModule } from '@/apps/squads/squads.module';
import { AuthModule } from '@/apps/auth/auth.module';
import { PermissionsModule } from '@/apps/permissions/permissions.module';
import { AgentsModule } from '@/apps/agents/agents.module';
import { HrModule } from '@/apps/hr/hr.module';
import { PullRequestsModule } from '@/apps/pull-requests/pull-requests.module';
import { SavedViewsModule } from '@/apps/saved-views/saved-views.module';
import { SchedulingModule } from '@/apps/scheduling/scheduling.module';
import { StandupModule } from '@/apps/standup/standup.module';
import { RemindersModule } from '@/apps/reminders/reminders.module';
import { MailModule } from '@/apps/mail/mail.module';
import { InvitationsModule } from '@/apps/invitations/invitations.module';
import { AllowlistsModule } from '@/apps/allowlists/allowlists.module';
import { AuditModule } from '@/apps/audit/audit.module';
import { AuditInterceptor } from '@/apps/audit/audit-interceptor';
import { ScheduleModule } from '@nestjs/schedule';
import { WorkflowsModule } from '@/apps/workflows/workflows.module';
import { DailyPlannerModule } from '@/apps/daily-planner/daily-planner.module';
import { ReportsModule } from '@/apps/reports/reports.module';
import { DemosModule } from '@/apps/demos/demos.module';
import { PG_SESSION_TIMEZONE } from '@/config/typeorm.config';

export interface CreateTestAppOptions {
  /** Extra feature modules to mount beyond the default set. */
  extraImports?: ModuleMetadata['imports'];
  /** Hook to override providers (stub external clients) before compile. */
  overrides?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
}

export async function createTestApp(options: CreateTestAppOptions = {}): Promise<INestApplication> {
  // Always provide a strong test JWT secret — env validator requires ≥32 chars.
  if (!process.env.AUTH_JWT_SECRET) {
    process.env.AUTH_JWT_SECRET = 'test-jwt-secret-please-do-not-use-in-prod-32+chars';
  }
  const TEST_DOMAINS = ['test.local', 'cu.test', 'external.test', 'infra.test', 'isolation.test', 'acme.com', 'initech.test', 'acme.test', 'test', 'workflow-fix.test', 'migration-mapping.test'];
  const existingDomains = (process.env.AUTH_ALLOWED_DOMAIN ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const d of TEST_DOMAINS) {
    if (!existingDomains.includes(d)) {
      existingDomains.push(d);
    }
  }
  process.env.AUTH_ALLOWED_DOMAIN = existingDomains.join(',');
  __resetEnvCacheForTests();

  const builder = Test.createTestingModule({
    imports: [
      ClsModule.forRoot(clsConfig),
      TypeOrmModule.forRootAsync({
        useFactory: () => {
          const url = process.env.DATABASE_URL ?? 'postgres://flow:flow@localhost:5432/flow_test';
          assertSafeTestDatabaseUrl(url);
          return {
            type: 'postgres' as const,
            url,
            synchronize: true,
            dropSchema: true,
            logging: false,
            autoLoadEntities: true,
            namingStrategy: new SnakeNamingStrategy(),
            extra: PG_SESSION_TIMEZONE,
            entities: [__dirname + '/../../src/data-service/entities/**/*.entity.{ts,js}'],
          };
        },
      }),
      HealthModule,
      UsersModule,
      WorkspacesModule,
      ProjectsModule,
      SpacesModule,
      BoardsModule,
      TasksModule,
      TimeTrackingModule,
      ActivityModule,
      SquadsModule,
      AuthModule,
      PermissionsModule,
      AgentsModule,
      HrModule,
      PullRequestsModule,
      SavedViewsModule,
      SchedulingModule,
      StandupModule,
      ScheduleModule.forRoot(),
      RemindersModule,
      MailModule,
      InvitationsModule,
      AllowlistsModule,
      AuditModule,
      WorkflowsModule,
      DailyPlannerModule,
      ReportsModule,
      DemosModule,
      ...(options.extraImports ?? []),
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
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: WorkspaceScopeGuard },
      { provide: APP_GUARD, useClass: SystemAdminGuard },
    ],
  });

  const moduleRef = await (options.overrides ? options.overrides(builder) : builder).compile();

  const app = moduleRef.createNestApplication({
    logger: process.env.TEST_LOG ? ['log', 'warn', 'error', 'debug', 'verbose'] : false,
  });
  await app.init();
  return app;
}
