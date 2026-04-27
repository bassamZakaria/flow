import { Type } from 'class-transformer';
import { IsArray, IsObject, IsOptional, ValidateNested } from 'class-validator';
import { EnumField, NumberField, StringField, UUIDField } from '@/common/decorators/field.decorators';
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
  @NumberField({ int: true, optional: true }) defaultEstimatedMinutes?: number;
  @StringField({ maxLength: 64, optional: true }) defaultAssigneeRole?: string;
  @IsOptional() @IsObject() config?: Record<string, unknown>;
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
  @IsArray() @ValidateNested({ each: true }) @Type(() => PhaseInputDto) phases!: PhaseInputDto[];
  @IsArray() @ValidateNested({ each: true }) @Type(() => StepInputDto) steps!: StepInputDto[];
  @IsArray() @ValidateNested({ each: true }) @Type(() => TransitionInputDto) transitions!: TransitionInputDto[];
  @IsArray() @ValidateNested({ each: true }) @Type(() => DependencyInputDto) dependencies!: DependencyInputDto[];
}

export class AssignWorkflowDto {
  @UUIDField() workflowUuid!: string;
}
