import { Injectable } from '@nestjs/common';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';

export interface ValidationStep {
  uuid: string;
  name: string;
  behaviorKind: WorkflowStepBehavior;
  phaseUuid: string;
  config: Record<string, unknown>;
}

export interface ValidationPhase { uuid: string; name: string; }

export interface ValidationConnection { fromUuid: string; toUuid: string; }

export interface ValidationVersion {
  phases: ValidationPhase[];
  steps: ValidationStep[];
  connections: ValidationConnection[];
}

export interface ValidationIssue {
  code: string;
  message: string;
  stepUuid?: string;
  phaseUuid?: string;
}

export interface ValidationReport {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

@Injectable()
export class WorkflowValidatorService {
  validate(version: ValidationVersion): ValidationReport {
    const errors: ValidationIssue[] = [];
    const warnings: ValidationIssue[] = [];
    const { phases, steps, connections } = version;

    if (steps.length === 0) {
      errors.push({ code: 'no_steps', message: 'Workflow must have at least one step' });
      return { errors, warnings };
    }

    const terminals = steps.filter(s => s.behaviorKind === WorkflowStepBehavior.Terminal);
    if (terminals.length === 0) {
      errors.push({ code: 'missing_terminal', message: 'Workflow must have one Terminal step' });
    }
    if (terminals.length > 1) {
      errors.push({ code: 'multiple_terminals', message: 'Workflow must have exactly one Terminal step' });
    }

    for (const c of connections) {
      if (c.fromUuid === c.toUuid) {
        errors.push({
          code: 'self_connection',
          message: 'A step cannot connect to itself',
          stepUuid: c.fromUuid,
        });
      }
    }

    const stepUuids = new Set(steps.map(s => s.uuid));
    for (const c of connections) {
      if (!stepUuids.has(c.fromUuid) || !stepUuids.has(c.toUuid)) {
        errors.push({
          code: 'connection_dangling_step',
          message: 'Connection references a step that does not exist in this version',
        });
      }
    }

    const phaseHasStep = new Map(phases.map(p => [p.uuid, false]));
    for (const s of steps) phaseHasStep.set(s.phaseUuid, true);
    for (const p of phases) {
      if (!phaseHasStep.get(p.uuid)) {
        errors.push({ code: 'empty_phase', message: `Phase "${p.name}" has no steps`, phaseUuid: p.uuid });
      }
    }

    return { errors, warnings };
  }
}
