import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkspaceClickupIntegration } from '@/data-service/entities/clickup-sync/workspace-clickup-integration.entity';
import { ClickupListMapping } from '@/data-service/entities/clickup-sync/clickup-list-mapping.entity';
import { ClickupSyncState } from '@/data-service/entities/clickup-sync/clickup-sync-state.entity';
import { ClickupSyncRun } from '@/data-service/entities/clickup-sync/clickup-sync-run.entity';
import { ClickupSyncConflict } from '@/data-service/entities/clickup-sync/clickup-sync-conflict.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { TasksModule } from '@/apps/tasks/tasks.module';
import { ActivityModule } from '@/apps/activity/activity.module';
import { ClickupSyncController } from './clickup-sync.controller';
import { ClickupSyncService } from './clickup-sync.service';
import { ClickupSyncRunnerService } from './clickup-sync-runner.service';
import { ClickupEntityWriterService } from './clickup-entity-writer.service';
import { ClickupApiClient } from './clickup-api.client';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkspaceClickupIntegration,
      ClickupListMapping,
      ClickupSyncState,
      ClickupSyncRun,
      ClickupSyncConflict,
      Project,
      Task,
      TaskComment,
      TimeEntry,
      User,
    ]),
    TasksModule,
    ActivityModule,
  ],
  controllers: [ClickupSyncController],
  providers: [
    ClickupSyncService,
    ClickupSyncRunnerService,
    ClickupEntityWriterService,
    ClickupApiClient,
  ],
  exports: [ClickupSyncService, ClickupSyncRunnerService],
})
export class ClickupSyncModule {}
