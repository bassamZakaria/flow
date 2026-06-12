import { Module } from '@nestjs/common';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';
import { ClickUpMapperService } from './clickup-mapper.service';
import { TasksModule } from '../tasks/tasks.module';

@Module({
  imports: [TasksModule],
  controllers: [ImportController],
  providers: [ImportService, ClickUpMapperService],
  exports: [ImportService, ClickUpMapperService],
})
export class ImportModule {}
