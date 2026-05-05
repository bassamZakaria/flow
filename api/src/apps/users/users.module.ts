import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '@/data-service/entities/user/user.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { WorkspaceMemberGuard } from './workspace-member.guard';

@Module({
  imports: [TypeOrmModule.forFeature([User, WorkspaceMember])],
  controllers: [UsersController],
  providers: [UsersService, WorkspaceMemberGuard],
  exports: [UsersService, WorkspaceMemberGuard],
})
export class UsersModule {}
