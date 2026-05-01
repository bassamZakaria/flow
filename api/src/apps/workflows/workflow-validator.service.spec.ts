import { WorkflowValidatorService } from './workflow-validator.service';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';

describe('WorkflowValidatorService', () => {
  const service = new WorkflowValidatorService();

  function buildVersion(overrides: Partial<{
    steps: Array<Partial<{ uuid: string; name: string; behaviorKind: WorkflowStepBehavior; phaseUuid: string; config: Record<string, unknown> }>>;
    phases: Array<Partial<{ uuid: string; name: string }>>;
    connections: Array<{ fromUuid: string; toUuid: string }>;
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
    }));
    return { phases, steps, connections: overrides.connections ?? [] };
  }

  it('errors when there are no steps', () => {
    const report = service.validate(buildVersion({ steps: [] }));
    expect(report.errors.map(e => e.code)).toContain('no_steps');
  });

  it('errors when no terminal step exists', () => {
    const report = service.validate(buildVersion({
      steps: [{ uuid: 'a' }, { uuid: 'b' }],
      connections: [{ fromUuid: 'a', toUuid: 'b' }],
    }));
    expect(report.errors.map(e => e.code)).toContain('missing_terminal');
  });

  it('errors when more than one terminal step exists', () => {
    const report = service.validate(buildVersion({
      steps: [
        { uuid: 't1', behaviorKind: WorkflowStepBehavior.Terminal },
        { uuid: 't2', behaviorKind: WorkflowStepBehavior.Terminal },
      ],
    }));
    expect(report.errors.map(e => e.code)).toContain('multiple_terminals');
  });

  it('accepts a step with multiple outgoing connections', () => {
    const report = service.validate(buildVersion({
      steps: [
        { uuid: 'design' },
        { uuid: 'dev' },
        { uuid: 'demo' },
        { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal },
      ],
      connections: [
        { fromUuid: 'design', toUuid: 'dev' },
        { fromUuid: 'dev', toUuid: 'demo' },
        { fromUuid: 'demo', toUuid: 't' },
        { fromUuid: 'demo', toUuid: 'design' },
        { fromUuid: 'demo', toUuid: 'dev' },
      ],
    }));
    expect(report.errors).toEqual([]);
  });

  it('errors when a phase has no steps', () => {
    const report = service.validate(buildVersion({
      phases: [{ uuid: 'p1' }, { uuid: 'p2' }],
      steps: [{ uuid: 'a', phaseUuid: 'p1' }, { uuid: 't', phaseUuid: 'p1', behaviorKind: WorkflowStepBehavior.Terminal }],
      connections: [{ fromUuid: 'a', toUuid: 't' }],
    }));
    expect(report.errors.map(e => e.code)).toContain('empty_phase');
  });

  it('passes a minimal valid workflow', () => {
    const report = service.validate(buildVersion({
      steps: [{ uuid: 'a' }, { uuid: 't', behaviorKind: WorkflowStepBehavior.Terminal }],
      connections: [{ fromUuid: 'a', toUuid: 't' }],
    }));
    expect(report.errors).toEqual([]);
  });

  it('rejects self-connections', () => {
    const phase = { uuid: 'p1', name: 'Phase 1' };
    const stepA = { uuid: 's1', name: 'A', behaviorKind: WorkflowStepBehavior.Plain, phaseUuid: 'p1', config: {} };
    const stepT = { uuid: 's2', name: 'T', behaviorKind: WorkflowStepBehavior.Terminal, phaseUuid: 'p1', config: {} };
    const report = service.validate({
      phases: [phase],
      steps: [stepA, stepT],
      connections: [
        { fromUuid: 's1', toUuid: 's1' },
        { fromUuid: 's1', toUuid: 's2' },
      ],
    });
    expect(report.errors.some(e => e.code === 'self_connection')).toBe(true);
  });
});
