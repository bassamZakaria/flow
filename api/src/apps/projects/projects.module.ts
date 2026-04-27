import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Project } from '@/data-service/entities/project/project.entity';
import { ProjectList } from '@/data-service/entities/project/project-list.entity';
import { Board } from '@/data-service/entities/board/board.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { ProjectListsService } from './project-lists.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { UsersModule } from '../users/users.module';
import { SpacesModule } from '../spaces/spaces.module';
import { AllowlistsModule } from '../allowlists/allowlists.module';

@Module({
  imports: [TypeOrmModule.forFeature([Project, ProjectList, Board, BoardColumn, Workflow, WorkflowAssignment]), WorkspacesModule, UsersModule, SpacesModule, AllowlistsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService, ProjectListsService],
  exports: [ProjectsService, ProjectListsService],
})
export class ProjectsModule {}
