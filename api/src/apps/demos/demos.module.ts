import { AllowlistsModule } from '@/apps/allowlists/allowlists.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DemoSession } from '@/data-service/entities/demo/demo-session.entity';
import { DemoSessionTask } from '@/data-service/entities/demo/demo-session-task.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { ActivityModule } from '@/apps/activity/activity.module';
import { DemosController } from './demos.controller';
import { DemosService } from './demos.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DemoSession,
      DemoSessionTask,
      Project,
      Task,
      User,
      TimeEntry,
      TaskComment,
    ]),
    ActivityModule,
    AllowlistsModule,
  ],
  controllers: [DemosController],
  providers: [DemosService],
  exports: [DemosService],
})
export class DemosModule {}
