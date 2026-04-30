import { EmailField, EnumField } from '@/common/decorators/field.decorators';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { InvitationMode } from '../invitation-status.enum';

export class CreateInvitationsDto {
  @EmailField({ each: true, arrayMinSize: 1, arrayMaxSize: 100 })
  emails!: string[];

  @EnumField(() => WorkspaceRole, { optional: true })
  role?: WorkspaceRole;

  @EnumField(() => InvitationMode, { optional: true })
  mode?: InvitationMode;
}
