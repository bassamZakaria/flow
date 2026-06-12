import { EnumField } from '@/common/decorators/field.decorators';

export enum ConflictResolutionAction {
  KeepFlow = 'KEEP_FLOW',
  TakeClickup = 'TAKE_CLICKUP',
}

export class ResolveConflictDto {
  @EnumField(() => ConflictResolutionAction)
  resolution!: ConflictResolutionAction;
}
