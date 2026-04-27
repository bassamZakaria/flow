import { EntityManager } from 'typeorm';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { WorkflowPhase } from '@/data-service/entities/workflow/workflow-phase.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowTransition } from '@/data-service/entities/workflow/workflow-transition.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import {
  WorkflowStatus, WorkflowVersionStatus, WorkflowStepBehavior, WorkflowTransitionKind,
} from '@/common/enums/workflow.enums';

const PHASES = [
  { name: 'Design', color: '#A855F7' },
  { name: 'Development', color: '#3B82F6' },
  { name: 'Demo', color: '#F59E0B' },
  { name: 'Done', color: '#22C55E' },
];

const STEPS: Array<{
  phaseName: string; name: string; behavior: WorkflowStepBehavior; role: string | null;
}> = [
  { phaseName: 'Design',      name: 'Research',                    behavior: WorkflowStepBehavior.Plain,            role: 'designer' },
  { phaseName: 'Design',      name: 'Pending Design',              behavior: WorkflowStepBehavior.PendingGate,      role: null },
  { phaseName: 'Design',      name: 'Design',                      behavior: WorkflowStepBehavior.Plain,            role: 'designer' },
  { phaseName: 'Design',      name: 'Pending Design Review',       behavior: WorkflowStepBehavior.PendingGate,      role: null },
  { phaseName: 'Design',      name: 'Design Review',               behavior: WorkflowStepBehavior.Review,           role: 'design-reviewer' },
  { phaseName: 'Design',      name: 'Pending Fix Design Comments', behavior: WorkflowStepBehavior.PendingGate,      role: null },
  { phaseName: 'Design',      name: 'Fix Design Comments',         behavior: WorkflowStepBehavior.Plain,            role: 'designer' },
  { phaseName: 'Development', name: 'Pending Development',         behavior: WorkflowStepBehavior.PendingGate,      role: null },
  { phaseName: 'Development', name: 'Development',                 behavior: WorkflowStepBehavior.Plain,            role: 'engineer' },
  { phaseName: 'Development', name: 'Pending PR Review',           behavior: WorkflowStepBehavior.PendingGate,      role: null },
  { phaseName: 'Development', name: 'PR Review',                   behavior: WorkflowStepBehavior.Review,           role: 'pr-reviewer' },
  { phaseName: 'Development', name: 'Pending Fix Review Comments', behavior: WorkflowStepBehavior.PendingGate,      role: null },
  { phaseName: 'Development', name: 'Fix Review Comments',         behavior: WorkflowStepBehavior.Plain,            role: 'engineer' },
  { phaseName: 'Demo',        name: 'Pending Demo',                behavior: WorkflowStepBehavior.PendingGate,      role: null },
  { phaseName: 'Demo',        name: 'Demo',                        behavior: WorkflowStepBehavior.BounceCheckpoint, role: null },
  { phaseName: 'Done',        name: 'Pending Deployment',          behavior: WorkflowStepBehavior.PendingGate,      role: null },
  { phaseName: 'Done',        name: 'Deployed',                    behavior: WorkflowStepBehavior.Terminal,         role: null },
];

export async function seedDefaultWorkflow(
  manager: EntityManager,
  workspaceId: number,
  createdById: number | null,
): Promise<Workflow> {
  const existing = await manager.findOne(Workflow, { where: { workspaceId, isSystem: true } });
  if (existing) return existing;

  const workflow = await manager.save(Workflow, manager.create(Workflow, {
    workspaceId, name: 'Default (Web App)',
    description: 'Standard 4-phase software workflow',
    color: '#6366F1', status: WorkflowStatus.Active, isSystem: true, createdById,
  }));

  const version = await manager.save(WorkflowVersion, manager.create(WorkflowVersion, {
    workflowId: workflow.id, versionNumber: 1,
    status: WorkflowVersionStatus.Published,
    publishedAt: new Date(), publishedById: createdById,
  }));

  const phaseIdByName = new Map<string, number>();
  for (let i = 0; i < PHASES.length; i++) {
    const p = PHASES[i];
    const saved = await manager.save(WorkflowPhase, manager.create(WorkflowPhase, {
      workflowVersionId: version.id, name: p.name, color: p.color, position: i,
    }));
    phaseIdByName.set(p.name, saved.id);
  }

  const stepIdByName = new Map<string, number>();
  const stepUuidByName = new Map<string, string>();
  for (let i = 0; i < STEPS.length; i++) {
    const s = STEPS[i];
    const saved = await manager.save(WorkflowStep, manager.create(WorkflowStep, {
      workflowVersionId: version.id,
      workflowPhaseId: phaseIdByName.get(s.phaseName)!,
      name: s.name, behaviorKind: s.behavior, position: i,
      defaultAssigneeRole: s.role, config: {},
    }));
    stepIdByName.set(s.name, saved.id);
    stepUuidByName.set(s.name, saved.uuid);
  }

  // Resolve Demo → Development bounce target
  const demoId = stepIdByName.get('Demo')!;
  const devUuid = stepUuidByName.get('Development')!;
  const demo = await manager.findOne(WorkflowStep, { where: { id: demoId } });
  if (demo) {
    demo.config = { bounceTargetStepUuid: devUuid };
    await manager.save(WorkflowStep, demo);
  }

  // Forward transitions between consecutive steps
  const stepIds = STEPS.map(s => stepIdByName.get(s.name)!);
  for (let i = 0; i < stepIds.length - 1; i++) {
    await manager.save(WorkflowTransition, manager.create(WorkflowTransition, {
      workflowVersionId: version.id,
      fromStepId: stepIds[i], toStepId: stepIds[i + 1],
      kind: WorkflowTransitionKind.Forward,
    }));
  }
  // Backward loops for re-review
  for (const [from, to] of [
    ['Fix Design Comments', 'Design Review'],
    ['Fix Review Comments', 'PR Review'],
  ] as const) {
    await manager.save(WorkflowTransition, manager.create(WorkflowTransition, {
      workflowVersionId: version.id,
      fromStepId: stepIdByName.get(from)!, toStepId: stepIdByName.get(to)!,
      kind: WorkflowTransitionKind.Backward,
    }));
  }
  // Bounce: Demo → Development
  await manager.save(WorkflowTransition, manager.create(WorkflowTransition, {
    workflowVersionId: version.id,
    fromStepId: stepIdByName.get('Demo')!, toStepId: stepIdByName.get('Development')!,
    kind: WorkflowTransitionKind.Bounce,
  }));

  workflow.currentVersionId = version.id;
  await manager.save(Workflow, workflow);

  return workflow;
}

export async function seedAssignProjects(manager: EntityManager, workspaceId: number): Promise<void> {
  const workflow = await manager.findOne(Workflow, { where: { workspaceId, isSystem: true } });
  if (!workflow || !workflow.currentVersionId) return;
  const projects = await manager.find(Project, { where: { workspaceId } });
  for (const project of projects) {
    const exists = await manager.findOne(WorkflowAssignment, { where: { projectId: project.id } });
    if (exists) continue;
    await manager.save(WorkflowAssignment, manager.create(WorkflowAssignment, {
      projectId: project.id,
      workflowId: workflow.id,
      workflowVersionId: workflow.currentVersionId,
    }));
  }
}
