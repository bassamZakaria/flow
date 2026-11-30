import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { TimeTrackingController } from './time-tracking.controller';
import { TimeTrackingService } from './time-tracking.service';
import { AllowlistsModule } from '@/apps/allowlists/allowlists.module';

@Module({
  imports: [TypeOrmModule.forFeature([TimeEntry, Task, User, Project]), AllowlistsModule],
  controllers: [TimeTrackingController],
  providers: [TimeTrackingService],
  exports: [TimeTrackingService],
})
export class TimeTrackingModule {}
