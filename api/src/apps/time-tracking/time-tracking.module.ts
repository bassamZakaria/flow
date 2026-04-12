import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { TimeTrackingController } from './time-tracking.controller';
import { TimeTrackingService } from './time-tracking.service';

@Module({
  imports: [TypeOrmModule.forFeature([TimeEntry, Task, TaskPhase, User])],
  controllers: [TimeTrackingController],
  providers: [TimeTrackingService],
  exports: [TimeTrackingService],
})
export class TimeTrackingModule {}
