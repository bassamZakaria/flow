import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { PhaseStep } from '@/data-service/entities/task/phase-step.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { PhasesController } from './phases.controller';
import { PhasesService } from './phases.service';
import { UsersModule } from '../users/users.module';
import { TasksModule } from '../tasks/tasks.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([TaskPhase, PhaseStep, ReviewRound, Task]),
    UsersModule,
    TasksModule,
  ],
  controllers: [PhasesController],
  providers: [PhasesService],
  exports: [PhasesService],
})
export class PhasesModule {}
