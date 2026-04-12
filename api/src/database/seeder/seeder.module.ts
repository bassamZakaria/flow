import { Module } from '@nestjs/common';
import { SeederService } from './seeder.service';
import { TasksModule } from '@/apps/tasks/tasks.module';

@Module({
  imports: [TasksModule],
  providers: [SeederService],
  exports: [SeederService],
})
export class SeederModule {}
