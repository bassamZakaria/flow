import { EnumField, NumberField, UUIDField } from '@/common/decorators/field.decorators';
import { SquadRole } from '@/common/enums/domain.enums';

export class AddSquadMemberDto {
  @UUIDField()
  userUuid!: string;

  @EnumField(() => SquadRole, { optional: true })
  role?: SquadRole;

  @NumberField({ optional: true, int: true, min: 0, max: 100 })
  capacityPercent?: number;
}

export class UpdateSquadMemberRoleDto {
  @EnumField(() => SquadRole, { optional: true })
  role?: SquadRole;

  @NumberField({ optional: true, int: true, min: 0, max: 100 })
  capacityPercent?: number;
}
