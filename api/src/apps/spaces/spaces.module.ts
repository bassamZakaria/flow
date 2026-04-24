import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Space } from '@/data-service/entities/space.entity';
import { Folder } from '@/data-service/entities/folder.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { SpacesController } from './spaces.controller';
import { SpacesService } from './spaces.service';
import { FoldersService } from './folders.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { AllowlistsModule } from '../allowlists/allowlists.module';

@Module({
  imports: [TypeOrmModule.forFeature([Space, Folder, Project]), WorkspacesModule, AllowlistsModule],
  controllers: [SpacesController],
  providers: [SpacesService, FoldersService],
  exports: [SpacesService, FoldersService],
})
export class SpacesModule {}
