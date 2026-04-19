import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClsModule } from 'nestjs-cls';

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
import { LabelsModule } from '@/apps/labels/labels.module';
import { TasksModule } from '@/apps/tasks/tasks.module';
import { PhasesModule } from '@/apps/phases/phases.module';
import { TimeTrackingModule } from '@/apps/time-tracking/time-tracking.module';
import { ActivityModule } from '@/apps/activity/activity.module';
import { ImportModule } from '@/apps/import/import.module';
import { SpacesModule } from '@/apps/spaces/spaces.module';
import { SquadsModule } from '@/apps/squads/squads.module';
import { AuthModule } from '@/apps/auth/auth.module';
import { FeatureFlagsModule } from '@/apps/feature-flags/feature-flags.module';
import { HrModule } from '@/apps/hr/hr.module';
import { IntegrationsModule } from '@/apps/integrations/integrations.module';
import { PullRequestsModule } from '@/apps/pull-requests/pull-requests.module';
import { SavedViewsModule } from '@/apps/saved-views/saved-views.module';
import { SchedulingModule } from '@/apps/scheduling/scheduling.module';
import { StandupModule } from '@/apps/standup/standup.module';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ClsModule.forRoot(clsConfig),
      TypeOrmModule.forRoot({
        type: 'sqlite',
        database: ':memory:',
        synchronize: true,
        logging: false,
        autoLoadEntities: true,
        namingStrategy: new SnakeNamingStrategy(),
        entities: [__dirname + '/../../src/data-service/entities/**/*.entity.{ts,js}'],
      }),
      DataServiceModule,
      HealthModule,
      UsersModule,
      WorkspacesModule,
      ProjectsModule,
      SpacesModule,
      BoardsModule,
      LabelsModule,
      TasksModule,
      PhasesModule,
      TimeTrackingModule,
      ActivityModule,
      ImportModule,
      SquadsModule,
      AuthModule,
      FeatureFlagsModule,
      HrModule,
      IntegrationsModule,
      PullRequestsModule,
      SavedViewsModule,
      SchedulingModule,
      StandupModule,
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
      { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    ],
  }).compile();

  const app = moduleRef.createNestApplication({ logger: false });
  await app.init();
  return app;
}
