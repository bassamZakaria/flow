import { Injectable } from '@nestjs/common';
import { WorkflowStepBehavior, WorkflowTransitionKind } from '@/common/enums/workflow.enums';

export interface ValidationStep {
  uuid: string;
  name: string;
  behaviorKind: WorkflowStepBehavior;
  phaseUuid: string;
  config: Record<string, unknown>;
  defaultEstimatedMinutes?: number | null;
}

export interface ValidationPhase { uuid: string; name: string; }

export interface ValidationTransition { fromUuid: string; toUuid: string; kind?: WorkflowTransitionKind; }

export interface ValidationDependency { blockerUuid: string; blockedUuid: string; }

export interface ValidationVersion {
  phases: ValidationPhase[];
  steps: ValidationStep[];
  transitions: ValidationTransition[];
  dependencies: ValidationDependency[];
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
    const { phases, steps, transitions, dependencies } = version;

    if (steps.length === 0) {
      errors.push({ code: 'no_steps', message: 'Workflow must have at least one step' });
      return { errors, warnings: [] };
    }

    const terminals = steps.filter(s => s.behaviorKind === WorkflowStepBehavior.Terminal);
    if (terminals.length === 0) {
      errors.push({ code: 'missing_terminal', message: 'Workflow must have one Terminal step' });
    }
    if (terminals.length > 1) {
      errors.push({ code: 'multiple_terminals', message: 'Workflow must have exactly one Terminal step' });
    }

    const outAdj = new Map<string, string[]>();
    const inDeg = new Map<string, number>();
    for (const s of steps) { outAdj.set(s.uuid, []); inDeg.set(s.uuid, 0); }
    for (const t of transitions) {
      outAdj.get(t.fromUuid)?.push(t.toUuid);
      inDeg.set(t.toUuid, (inDeg.get(t.toUuid) ?? 0) + 1);
    }

    for (const s of steps) {
      const out = outAdj.get(s.uuid) ?? [];
      if ((inDeg.get(s.uuid) ?? 0) === 0 && out.length === 0 && steps.length > 1) {
        errors.push({ code: 'orphan_step', message: `Step "${s.name}" is unreachable`, stepUuid: s.uuid });
      }
    }

    if (terminals.length === 1) {
      const terminalUuid = terminals[0].uuid;
      for (const s of steps) {
        if (s.uuid === terminalUuid) continue;
        const seen = new Set<string>([s.uuid]);
        const stack = [s.uuid];
        let reached = false;
        while (stack.length) {
          const cur = stack.pop()!;
          if (cur === terminalUuid) { reached = true; break; }
          for (const next of outAdj.get(cur) ?? []) {
            if (!seen.has(next)) { seen.add(next); stack.push(next); }
          }
        }
        if (!reached) {
          errors.push({ code: 'dead_end', message: `Step "${s.name}" cannot reach terminal`, stepUuid: s.uuid });
        }
      }
    }

    const depAdj = new Map<string, string[]>();
    const depIn = new Map<string, number>();
    for (const s of steps) { depAdj.set(s.uuid, []); depIn.set(s.uuid, 0); }
    for (const d of dependencies) {
      depAdj.get(d.blockerUuid)?.push(d.blockedUuid);
      depIn.set(d.blockedUuid, (depIn.get(d.blockedUuid) ?? 0) + 1);
    }
    const queue = steps.filter(s => (depIn.get(s.uuid) ?? 0) === 0).map(s => s.uuid);
    let processed = 0;
    while (queue.length) {
      const cur = queue.shift()!;
      processed++;
      for (const next of depAdj.get(cur) ?? []) {
        depIn.set(next, (depIn.get(next) ?? 0) - 1);
        if ((depIn.get(next) ?? 0) === 0) queue.push(next);
      }
    }
    if (processed < steps.length) {
      errors.push({ code: 'dependency_cycle', message: 'Dependency graph has a cycle' });
    }

    const stepUuids = new Set(steps.map(s => s.uuid));
    for (const s of steps) {
      if (s.behaviorKind === WorkflowStepBehavior.BounceCheckpoint) {
        const target = (s.config as { bounceTargetStepUuid?: string }).bounceTargetStepUuid;
        if (!target || !stepUuids.has(target)) {
          errors.push({
            code: 'bounce_target_missing',
            message: `Step "${s.name}" has no valid bounce target`, stepUuid: s.uuid,
          });
        }
      }
    }

    const phaseHasStep = new Map(phases.map(p => [p.uuid, false]));
    for (const s of steps) phaseHasStep.set(s.phaseUuid, true);
    for (const p of phases) {
      if (!phaseHasStep.get(p.uuid)) {
        errors.push({ code: 'empty_phase', message: `Phase "${p.name}" has no steps`, phaseUuid: p.uuid });
      }
    }

    const warnings: ValidationIssue[] = [];

    const stepByUuid = new Map(steps.map(s => [s.uuid, s]));
    for (const t of transitions) {
      if (t.kind !== undefined && t.kind !== WorkflowTransitionKind.Forward) continue;
      const from = stepByUuid.get(t.fromUuid);
      const to = stepByUuid.get(t.toUuid);
      if (
        from?.behaviorKind === WorkflowStepBehavior.PendingGate &&
        to?.behaviorKind === WorkflowStepBehavior.PendingGate
      ) {
        warnings.push({
          code: 'consecutive_pending_gates',
          message: `Step "${from.name}" (PendingGate) connects directly to step "${to.name}" (PendingGate) via Forward transition; the engine handles this iteratively but the workflow shape is suspicious`,
          stepUuid: from.uuid,
        });
      }
    }

    // Dwell steps should declare a duration — without one, they're functionally
    // identical to Plain. Warn so the user can either set a duration or pick
    // a different behavior.
    for (const s of steps) {
      if (s.behaviorKind === WorkflowStepBehavior.Dwell) {
        const duration = s.defaultEstimatedMinutes;
        if (duration == null || duration <= 0) {
          warnings.push({
            code: 'dwell_without_duration',
            message: `Dwell step "${s.name}" has no duration set — task will sit indefinitely`,
            stepUuid: s.uuid,
          });
        }
      }
    }

    return { errors, warnings };
  }
}
