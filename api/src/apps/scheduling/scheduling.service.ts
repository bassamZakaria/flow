import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskDependency } from '@/data-service/entities/task/task-dependency.entity';
import { UserCapacity } from '@/data-service/entities/user/user-capacity.entity';
import { ProjectsService } from '../projects/projects.service';

/**
 * Auto-planner — stub pending rewrite for new lifecycle model.
 * The old phase-based scheduling algorithm needs to be updated
 * to work with flat lifecycle steps instead of two-phase model.
 */
@Injectable()
export class SchedulingService {
  private readonly logger = new Logger(SchedulingService.name);

  constructor(
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(TaskLifecycleStep) private readonly stepRepo: Repository<TaskLifecycleStep>,
    @InjectRepository(TaskDependency) private readonly depRepo: Repository<TaskDependency>,
    @InjectRepository(UserCapacity) private readonly capRepo: Repository<UserCapacity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly projectsService: ProjectsService,
  ) {}

  async schedule(_projectUuid: string): Promise<{ scheduled: number }> {
    this.logger.warn('Scheduling service is pending rewrite for lifecycle model');
    return { scheduled: 0 };
  }
}
