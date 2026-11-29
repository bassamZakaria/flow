import { Module } from '@nestjs/common';
import { SeederService } from './seeder.service';
import { UsersModule } from '@/apps/users/users.module';
import { WorkspacesModule } from '@/apps/workspaces/workspaces.module';
import { SpacesModule } from '@/apps/spaces/spaces.module';
import { ProjectsModule } from '@/apps/projects/projects.module';
import { SquadsModule } from '@/apps/squads/squads.module';
import { TasksModule } from '@/apps/tasks/tasks.module';
import { TimeTrackingModule } from '@/apps/time-tracking/time-tracking.module';

@Module({
  imports: [
    UsersModule,
    WorkspacesModule,
    SpacesModule,
    ProjectsModule,
    SquadsModule,
    TasksModule,
    TimeTrackingModule,
  ],
  providers: [SeederService],
  exports: [SeederService],
})
export class SeederModule {}
