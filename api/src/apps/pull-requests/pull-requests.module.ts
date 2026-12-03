import { AllowlistsModule } from '@/apps/allowlists/allowlists.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TaskPullRequest } from '@/data-service/entities/task/task-pull-request.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { PullRequestsController } from './pull-requests.controller';
import { PullRequestsService } from './pull-requests.service';

@Module({
  imports: [TypeOrmModule.forFeature([TaskPullRequest, Task, Project, User]), AllowlistsModule],
  controllers: [PullRequestsController],
  providers: [PullRequestsService],
  exports: [PullRequestsService],
})
export class PullRequestsModule {}
