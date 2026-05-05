import { BooleanField, EnumField, NumberField, StringField, UUIDField } from '@/common/decorators/field.decorators';

export const DAILY_PLAN_ITEM_STATUSES = {
  Planned: 'planned',
  Done: 'done',
  Carried: 'carried',
  Dropped: 'dropped',
} as const;
export type DailyPlanItemStatusValue =
  (typeof DAILY_PLAN_ITEM_STATUSES)[keyof typeof DAILY_PLAN_ITEM_STATUSES];

export class GetTodayQueryDto {
  // ISO date in user's TZ; if omitted, the server resolves "today" from
  // the requesting user's profile timezone.
  @StringField({ optional: true, maxLength: 10 })
  date?: string;
}

export class AddPlanItemDto {
  @UUIDField()
  taskUuid!: string;

  @NumberField({ optional: true, int: true, min: 0, max: 1440 })
  plannedMinutes?: number;

  @BooleanField({ optional: true })
  isPrivate?: boolean;
}

export class UpdatePlanItemDto {
  @NumberField({ optional: true, int: true, min: 0, max: 1440 })
  plannedMinutes?: number | null;

  @BooleanField({ optional: true })
  isPrivate?: boolean;

  @EnumField(() => DAILY_PLAN_ITEM_STATUSES, { optional: true })
  status?: DailyPlanItemStatusValue;
}

export class ReorderPlanDto {
  // Array of item UUIDs in the new order.
  @UUIDField({ each: true })
  itemUuids!: string[];
}

export class CommitPlanDto {
  // Confirmation only — no payload required, but kept as a class so validation
  // pipeline applies uniformly. The "Start the day" button hits POST /commit.
  @StringField({ optional: true, maxLength: 1 })
  _?: string;
}
