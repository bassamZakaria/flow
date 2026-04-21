import { EnumField, NumberField, StringField, UUIDField } from '@/common/decorators/field.decorators';
import { ReviewRoundStatus } from '@/common/enums/domain.enums';

export class TransitionPhaseDto {
  @StringField()
  toStatus!: string;

  @StringField({ optional: true })
  comment?: string;

  @UUIDField({ optional: true })
  reviewerUuid?: string;
}

export class UpdatePhaseStepDto {
  @UUIDField({ optional: true })
  assigneeUuid?: string | null;

  @NumberField({ optional: true, int: true, min: 0 })
  estimatedMinutes?: number;
}

export class UpdateReviewRoundDto {
  @EnumField(() => ReviewRoundStatus)
  status!: ReviewRoundStatus;

  @StringField({ optional: true, maxLength: 10_000 })
  feedback?: string;

  @UUIDField({ optional: true })
  reviewerUuid?: string;
}
