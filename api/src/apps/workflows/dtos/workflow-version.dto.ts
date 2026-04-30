import {
  EnumField,
  NestedField,
  NumberField,
  ObjectField,
  StringField,
  UUIDField,
} from '@/common/decorators/field.decorators';
import { WorkflowStepBehavior, WorkflowTransitionKind } from '@/common/enums/workflow.enums';

export class PhaseInputDto {
  @UUIDField({ optional: true }) uuid?: string;
  @StringField({ maxLength: 80 }) name!: string;
  @StringField({ maxLength: 16 }) color!: string;
  @NumberField({ int: true, min: 0 }) position!: number;
}

export class StepInputDto {
  @UUIDField({ optional: true }) uuid?: string;
  @UUIDField() phaseUuid!: string;
  @StringField({ maxLength: 120 }) name!: string;
  @EnumField(() => WorkflowStepBehavior) behaviorKind!: WorkflowStepBehavior;
  @NumberField({ int: true, min: 0 }) position!: number;
  @ObjectField({ optional: true }) config?: Record<string, unknown>;
  @NumberField({ optional: true }) canvasX?: number;
  @NumberField({ optional: true }) canvasY?: number;
}

export class TransitionInputDto {
  @UUIDField({ optional: true }) uuid?: string;
  @UUIDField() fromStepUuid!: string;
  @UUIDField() toStepUuid!: string;
  @EnumField(() => WorkflowTransitionKind) kind!: WorkflowTransitionKind;
  @StringField({ maxLength: 80, optional: true, allowEmpty: true }) label?: string;
}

export class DependencyInputDto {
  @UUIDField({ optional: true }) uuid?: string;
  @UUIDField() blockerStepUuid!: string;
  @UUIDField() blockedStepUuid!: string;
}

export class BulkUpsertVersionDto {
  @NestedField({ isArray: true, type: () => PhaseInputDto }) phases!: PhaseInputDto[];
  @NestedField({ isArray: true, type: () => StepInputDto }) steps!: StepInputDto[];
  @NestedField({ isArray: true, type: () => TransitionInputDto }) transitions!: TransitionInputDto[];
  @NestedField({ isArray: true, type: () => DependencyInputDto }) dependencies!: DependencyInputDto[];
}

export class AssignWorkflowDto {
  @UUIDField() workflowUuid!: string;
}
