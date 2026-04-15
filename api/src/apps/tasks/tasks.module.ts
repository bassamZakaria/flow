import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLabel } from '@/data-service/entities/task/task-label.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { TaskAttachment } from '@/data-service/entities/task/task-attachment.entity';
import { TaskDependency } from '@/data-service/entities/task/task-dependency.entity';
import { TaskChecklist } from '@/data-service/entities/task/task-checklist.entity';
import { ChecklistItem } from '@/data-service/entities/task/checklist-item.entity';
import { TaskAssignee } from '@/data-service/entities/task/task-assignee.entity';
import { TaskRelationship } from '@/data-service/entities/task/task-relationship.entity';
import { TaskWatcher } from '@/data-service/entities/task/task-watcher.entity';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { PhaseStep } from '@/data-service/entities/task/phase-step.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { TaskLifecycleService } from './task-lifecycle.service';
import { ProjectsModule } from '../projects/projects.module';
import { UsersModule } from '../users/users.module';
import { LabelsModule } from '../labels/labels.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Task,
      TaskLabel,
      TaskComment,
      TaskAttachment,
      TaskDependency,
      TaskChecklist,
      ChecklistItem,
      TaskAssignee,
      TaskRelationship,
      TaskWatcher,
      TaskPhase,
      PhaseStep,
      ReviewRound,
    ]),
    ProjectsModule,
    UsersModule,
    LabelsModule,
  ],
  controllers: [TasksController],
  providers: [TasksService, TaskLifecycleService],
  exports: [TasksService, TaskLifecycleService],
})
export class TasksModule {}
