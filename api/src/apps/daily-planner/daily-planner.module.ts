import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DailyPlan } from '@/data-service/entities/daily-planner/daily-plan.entity';
import { DailyPlanItem } from '@/data-service/entities/daily-planner/daily-plan-item.entity';
import { DailyPlanRevision } from '@/data-service/entities/daily-planner/daily-plan-revision.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { DailyPlannerController } from './daily-planner.controller';
import { DailyPlannerService } from './daily-planner.service';
import { DailyPlannerScheduler } from './daily-planner.scheduler';

@Module({
  imports: [
    TypeOrmModule.forFeature([DailyPlan, DailyPlanItem, DailyPlanRevision, Task, TimeEntry, User, Workspace]),
  ],
  controllers: [DailyPlannerController],
  providers: [DailyPlannerService, DailyPlannerScheduler],
  exports: [DailyPlannerService],
})
export class DailyPlannerModule {}
