import { Test } from '@nestjs/testing';
import { INestApplication, Provider, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClsModule } from 'nestjs-cls';
import { assertSafeTestDatabaseUrl } from './test-data-source';
import { JwtAuthGuard } from '@/apps/auth/jwt-auth.guard';
import { WorkspaceScopeGuard } from '@/apps/auth/workspace-scope.guard';
import { __resetEnvCacheForTests } from '@/environments';

import { GlobalExceptionFilter } from '@/common/filters/global-exception.filter';
import { ResponseInterceptor } from '@/common/interceptors/response.interceptor';
import { clsConfig } from '@/config/cls.config';
import { DataServiceModule } from '@/data-service/data-service.module';
import { SnakeNamingStrategy } from '@/config/typeorm-naming-strategy';

import { HealthModule } from '@/apps/health/health.module';
import { UsersModule } from '@/apps/users/users.module';
import { WorkspacesModule } from '@/apps/workspaces/workspaces.module';
import { ProjectsModule } from '@/apps/projects/projects.module';
import { BoardsModule } from '@/apps/boards/boards.module';
import { TasksModule } from '@/apps/tasks/tasks.module';
import { TimeTrackingModule } from '@/apps/time-tracking/time-tracking.module';
import { ActivityModule } from '@/apps/activity/activity.module';
import { ImportModule } from '@/apps/import/import.module';
import { SpacesModule } from '@/apps/spaces/spaces.module';
import { SquadsModule } from '@/apps/squads/squads.module';
import { AuthModule } from '@/apps/auth/auth.module';
import { PermissionsModule } from '@/apps/permissions/permissions.module';
import { FeatureFlagsModule } from '@/apps/feature-flags/feature-flags.module';
import { HrModule } from '@/apps/hr/hr.module';
import { IntegrationsModule } from '@/apps/integrations/integrations.module';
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

export interface CreateTestAppOptions {
  /** When true, registers JwtAuthGuard + WorkspaceScopeGuard and sets FEATURE_AUTH_ENABLED=true. */
  authEnabled?: boolean;
}

export async function createTestApp(options: CreateTestAppOptions = {}): Promise<INestApplication> {
  if (options.authEnabled) {
    process.env.FEATURE_AUTH_ENABLED = 'true';
  } else {
    process.env.FEATURE_AUTH_ENABLED = 'false';
  }
  // Always provide a strong test JWT secret — env validator requires ≥32 chars
  // when FEATURE_AUTH_ENABLED=true, and the auth/invitations services still
  // call jwt.util when called directly even in dev-mode tests.
  if (!process.env.AUTH_JWT_SECRET) {
    process.env.AUTH_JWT_SECRET = 'test-jwt-secret-please-do-not-use-in-prod-32+chars';
  }
  if (!process.env.OAUTH_STATE_SECRET) {
    process.env.OAUTH_STATE_SECRET = 'test-oauth-state-secret-please-do-not-use-32+chars';
  }
  const TEST_DOMAINS = ['test.local', 'cu.test', 'external.test', 'infra.test', 'isolation.test', 'acme.com', 'acme.test', 'test'];
  const existingDomains = (process.env.AUTH_ALLOWED_DOMAIN ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const d of TEST_DOMAINS) {
    if (!existingDomains.includes(d)) {
      existingDomains.push(d);
    }
  }
  process.env.AUTH_ALLOWED_DOMAIN = existingDomains.join(',');
  __resetEnvCacheForTests();

  const guardProviders: Provider[] = options.authEnabled
    ? [
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: WorkspaceScopeGuard },
      ]
    : [];

  const moduleRef = await Test.createTestingModule({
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
            entities: [__dirname + '/../../src/data-service/entities/**/*.entity.{ts,js}'],
          };
        },
      }),
      DataServiceModule,
      HealthModule,
      UsersModule,
      WorkspacesModule,
      ProjectsModule,
      SpacesModule,
      BoardsModule,
      TasksModule,
      TimeTrackingModule,
      ActivityModule,
      ImportModule,
      SquadsModule,
      AuthModule,
      PermissionsModule,
      FeatureFlagsModule,
      HrModule,
      IntegrationsModule,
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
      ...guardProviders,
    ],
  }).compile();

  const app = moduleRef.createNestApplication({
    logger: process.env.TEST_LOG ? ['log', 'warn', 'error', 'debug', 'verbose'] : false,
  });
  await app.init();
  return app;
}
