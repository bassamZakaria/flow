import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiKey } from '@/data-service/entities/user/api-key.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { AuditModule } from '@/apps/audit/audit.module';
import { AgentsController } from './agents.controller';
import { AgentsService } from './agents.service';

@Module({
  imports: [TypeOrmModule.forFeature([ApiKey, WorkspaceMember]), AuditModule],
  controllers: [AgentsController],
  providers: [AgentsService],
})
export class AgentsModule {}
