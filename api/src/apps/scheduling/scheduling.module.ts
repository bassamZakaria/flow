import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { PhaseStep } from '@/data-service/entities/task/phase-step.entity';
import { TaskDependency } from '@/data-service/entities/task/task-dependency.entity';
import { UserCapacity } from '@/data-service/entities/user/user-capacity.entity';
import { SchedulingController } from './scheduling.controller';
import { SchedulingService } from './scheduling.service';
import { ProjectsModule } from '../projects/projects.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Task, TaskPhase, PhaseStep, TaskDependency, UserCapacity]),
    ProjectsModule,
  ],
  controllers: [SchedulingController],
  providers: [SchedulingService],
  exports: [SchedulingService],
})
export class SchedulingModule {}
