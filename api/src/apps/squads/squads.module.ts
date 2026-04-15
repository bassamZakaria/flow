import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Squad } from '@/data-service/entities/squad/squad.entity';
import { SquadMember } from '@/data-service/entities/squad/squad-member.entity';
import { SquadsController } from './squads.controller';
import { SquadsService } from './squads.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Squad, SquadMember]),
    WorkspacesModule,
    UsersModule,
  ],
  controllers: [SquadsController],
  providers: [SquadsService],
  exports: [SquadsService],
})
export class SquadsModule {}
