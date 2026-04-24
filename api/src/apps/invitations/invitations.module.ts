import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkspaceInvitation } from '@/data-service/entities/workspace/workspace-invitation.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { InvitationsService } from './invitations.service';
import { InvitationsController } from './invitations.controller';
import { InvitationsPublicController } from './invitations-public.controller';

@Module({
  imports: [TypeOrmModule.forFeature([WorkspaceInvitation, Workspace, WorkspaceMember, User])],
  providers: [InvitationsService],
  controllers: [InvitationsController, InvitationsPublicController],
  exports: [InvitationsService],
})
export class InvitationsModule {}
