import { EnumField, UUIDField } from '@/common/decorators/field.decorators';
import { SquadRole } from '@/common/enums/domain.enums';

export class AddSquadMemberDto {
  @UUIDField()
  userUuid!: string;

  @EnumField(() => SquadRole, { optional: true })
  role?: SquadRole;
}

export class UpdateSquadMemberRoleDto {
  @EnumField(() => SquadRole)
  role!: SquadRole;
}
