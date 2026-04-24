import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { TaskAttachment } from '@/data-service/entities/task/task-attachment.entity';
import { TaskDependency } from '@/data-service/entities/task/task-dependency.entity';
import { TaskChecklist } from '@/data-service/entities/task/task-checklist.entity';
import { ChecklistItem } from '@/data-service/entities/task/checklist-item.entity';
import { TaskAssignee } from '@/data-service/entities/task/task-assignee.entity';
import { TaskRelationship } from '@/data-service/entities/task/task-relationship.entity';
import { TaskWatcher } from '@/data-service/entities/task/task-watcher.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { PhaseAttempt } from '@/data-service/entities/task/phase-attempt.entity';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { TaskLifecycleService } from './task-lifecycle.service';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';
import { ProjectsModule } from '../projects/projects.module';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Task,
      TaskComment,
      TaskAttachment,
      TaskDependency,
      TaskChecklist,
      ChecklistItem,
      TaskAssignee,
      TaskRelationship,
      TaskWatcher,
      TaskLifecycleStep,
      TaskStatusLog,
      ReviewRound,
      PhaseAttempt,
    ]),
    ProjectsModule,
    UsersModule,
    NotificationsModule,
  ],
  controllers: [TasksController],
  providers: [TasksService, TaskLifecycleService, LifecycleAssigneeSyncService],
  exports: [TasksService, TaskLifecycleService, LifecycleAssigneeSyncService],
})
export class TasksModule {}
