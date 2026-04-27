import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StandupReport } from '@/data-service/entities/activity/standup-report.entity';
import { Squad } from '@/data-service/entities/squad/squad.entity';
import { SquadMember } from '@/data-service/entities/squad/squad-member.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { StandupController } from './standup.controller';
import { StandupService } from './standup.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StandupReport,
      Squad,
      SquadMember,
      Task,
      TaskStatusLog,
      TimeEntry,
      User,
      WorkspaceMember,
      Workspace,
      WorkflowStep,
    ]),
  ],
  controllers: [StandupController],
  providers: [StandupService],
  exports: [StandupService],
})
export class StandupModule {}
