import { WorkflowValidatorService } from './workflow-validator.service';
import { WorkflowStepBehavior, WorkflowTransitionKind } from '@/common/enums/workflow.enums';

describe('WorkflowValidatorService', () => {
  const validator = new WorkflowValidatorService();

  function buildVersion(overrides: Partial<{
    steps: Array<Partial<{ uuid: string; name: string; behaviorKind: WorkflowStepBehavior; phaseUuid: string; config: Record<string, unknown>; defaultEstimatedMinutes: number | null }>>;
    phases: Array<Partial<{ uuid: string; name: string }>>;
    transitions: Array<{ fromUuid: string; toUuid: string; kind?: WorkflowTransitionKind }>;
    dependencies: Array<{ blockerUuid: string; blockedUuid: string }>;
  }> = {}) {
    const phases = (overrides.phases ?? [{ uuid: 'p1', name: 'Phase 1' }]).map((p, i) => ({
      uuid: p.uuid ?? `p${i + 1}`, name: p.name ?? `Phase ${i + 1}`,
    }));
    const steps = (overrides.steps ?? []).map((s, i) => ({
      uuid: s.uuid ?? `s${i + 1}`,
      name: s.name ?? `Step ${i + 1}`,
      behaviorKind: s.behaviorKind ?? WorkflowStepBehavior.Plain,
      phaseUuid: s.phaseUuid ?? phases[0].uuid,
      config: s.config ?? {},
      defaultEstimatedMinutes: (s as { defaultEstimatedMinutes?: number | null }).defaultEstimatedMinutes,
    }));
    return { phases, steps, transitions: overrides.transitions ?? [], dependencies: overrides.dependencies ?? [] };
  }

  it('errors when there are no steps', () => {
    const report = validator.validate(buildVersion({ steps: [] }));
    expect(report.errors.map(e => e.code)).toContain('no_steps');
  });

  it('errors when no terminal step exists', () => {
    const report = validator.validate(buildVersion({
      steps: [{ uuid: 'a' }, { uuid: 'b' }],
      transitions: [{ fromUuid: 'a', toUuid: 'b' }],
    }));
    expect(report.errors.map(e => e.code)).toContain('missing_terminal');
  });

  it('errors when more than one terminal step exists', () => {
    const report = validator.validate(buildVersion({
      steps: [
        { uuid: 't1', behaviorKind: WorkflowStepBehavior.Terminal },
        { uuid: 't2', behaviorKind: WorkflowStepBehavior.Terminal },
      ],
    }));
    expect(report.errors.map(e => e.code)).toContain('multiple_terminals');
  });

  it('errors when a step is unreachable (orphan)', () => {
    const report = validator.validate(buildVersion({
      steps: [{ uuid: 'a' }, { uuid: 'b' }, { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal }],
      transitions: [{ fromUuid: 'a', toUuid: 't' }],
    }));
    expect(report.errors.map(e => e.code)).toContain('orphan_step');
  });

  it('errors when terminal is unreachable from some step (dead_end)', () => {
    const report = validator.validate(buildVersion({
      steps: [{ uuid: 'a' }, { uuid: 'b' }, { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal }],
      transitions: [{ fromUuid: 'a', toUuid: 'b' }, { fromUuid: 'a', toUuid: 't' }],
    }));
    expect(report.errors.map(e => e.code)).toContain('dead_end');
  });

  it('errors on cyclic dependency graph', () => {
    const report = validator.validate(buildVersion({
      steps: [{ uuid: 'a' }, { uuid: 'b' }, { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal }],
      transitions: [{ fromUuid: 'a', toUuid: 't' }, { fromUuid: 'b', toUuid: 't' }],
      dependencies: [{ blockerUuid: 'a', blockedUuid: 'b' }, { blockerUuid: 'b', blockedUuid: 'a' }],
    }));
    expect(report.errors.map(e => e.code)).toContain('dependency_cycle');
  });

  it('accepts a step with multiple outgoing Bounce edges (edge-driven bounces)', () => {
    // Demo step fans out: bounce to Design OR bounce to Dev OR forward to Done.
    const report = validator.validate(buildVersion({
      steps: [
        { uuid: 'design' },
        { uuid: 'dev' },
        { uuid: 'demo' },
        { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal },
      ],
      transitions: [
        { fromUuid: 'design', toUuid: 'dev' },
        { fromUuid: 'dev', toUuid: 'demo' },
        { fromUuid: 'demo', toUuid: 't' },
        { fromUuid: 'demo', toUuid: 'design', kind: WorkflowTransitionKind.Bounce },
        { fromUuid: 'demo', toUuid: 'dev', kind: WorkflowTransitionKind.Bounce },
      ],
    }));
    expect(report.errors).toEqual([]);
  });

  it('errors when a phase has no steps', () => {
    const report = validator.validate(buildVersion({
      phases: [{ uuid: 'p1' }, { uuid: 'p2' }],
      steps: [{ uuid: 'a', phaseUuid: 'p1' }, { uuid: 't', phaseUuid: 'p1', behaviorKind: WorkflowStepBehavior.Terminal }],
      transitions: [{ fromUuid: 'a', toUuid: 't' }],
    }));
    expect(report.errors.map(e => e.code)).toContain('empty_phase');
  });

  it('warns when a Dwell step has no duration', () => {
    const report = validator.validate(buildVersion({
      steps: [
        { uuid: 'd', behaviorKind: WorkflowStepBehavior.Dwell },
        { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal },
      ],
      transitions: [{ fromUuid: 'd', toUuid: 't' }],
    }));
    expect(report.warnings.map(w => w.code)).toContain('dwell_without_duration');
  });

  it('does NOT warn when a Dwell step has a positive duration', () => {
    const report = validator.validate(buildVersion({
      steps: [
        { uuid: 'd', behaviorKind: WorkflowStepBehavior.Dwell, defaultEstimatedMinutes: 30 },
        { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal },
      ],
      transitions: [{ fromUuid: 'd', toUuid: 't' }],
    }));
    expect(report.warnings.map(w => w.code)).not.toContain('dwell_without_duration');
  });

  it('passes a minimal valid workflow', () => {
    const report = validator.validate(buildVersion({
      steps: [{ uuid: 'a' }, { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal }],
      transitions: [{ fromUuid: 'a', toUuid: 't' }],
    }));
    expect(report.errors).toEqual([]);
  });
});
