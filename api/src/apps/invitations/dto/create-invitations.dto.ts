import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsEnum, IsOptional } from 'class-validator';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { InvitationMode } from '../invitation-status.enum';

export class CreateInvitationsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @Type(() => String)
  @IsEmail({}, { each: true })
  emails!: string[];

  @IsOptional()
  @IsEnum(WorkspaceRole)
  role?: WorkspaceRole;

  @IsOptional()
  @IsEnum(InvitationMode)
  mode?: InvitationMode;
}
