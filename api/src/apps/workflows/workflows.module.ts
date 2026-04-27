import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { WorkflowPhase } from '@/data-service/entities/workflow/workflow-phase.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowTransition } from '@/data-service/entities/workflow/workflow-transition.entity';
import { WorkflowDependency } from '@/data-service/entities/workflow/workflow-dependency.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { WorkflowsController } from './workflows.controller';
import { WorkflowVersionsController } from './workflow-versions.controller';
import { WorkflowMigrationController } from './workflow-migration.controller';
import { WorkflowsService } from './workflows.service';
import { WorkflowValidatorService } from './workflow-validator.service';
import { WorkflowAssignmentsService } from './workflow-assignments.service';
import { WorkflowVersionsService } from './workflow-versions.service';
import { WorkflowMigrationService } from './workflow-migration.service';

@Module({
  imports: [TypeOrmModule.forFeature([
    Workflow, WorkflowVersion, WorkflowPhase, WorkflowStep,
    WorkflowTransition, WorkflowDependency, WorkflowAssignment,
    Project, Task, TaskLifecycleStep,
  ])],
  controllers: [WorkflowsController, WorkflowVersionsController, WorkflowMigrationController],
  providers: [WorkflowsService, WorkflowValidatorService, WorkflowAssignmentsService, WorkflowVersionsService, WorkflowMigrationService],
  exports: [WorkflowsService, WorkflowValidatorService, WorkflowAssignmentsService, WorkflowVersionsService, WorkflowMigrationService],
})
export class WorkflowsModule {}
