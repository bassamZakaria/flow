import { EntityManager } from 'typeorm';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { WorkflowPhase } from '@/data-service/entities/workflow/workflow-phase.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowConnection } from '@/data-service/entities/workflow/workflow-connection.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import {
  WorkflowStatus, WorkflowVersionStatus, WorkflowStepBehavior,
} from '@/common/enums/workflow.enums';

const PHASES = [
  { name: 'Design', color: '#A855F7' },
  { name: 'Development', color: '#3B82F6' },
  { name: 'Demo', color: '#F59E0B' },
  { name: 'Done', color: '#22C55E' },
];

const STEPS: Array<{
  phaseName: string; name: string; behavior: WorkflowStepBehavior;
}> = [
  { phaseName: 'Design',      name: 'Research',                    behavior: WorkflowStepBehavior.Plain    },
  { phaseName: 'Design',      name: 'Pending Design',              behavior: WorkflowStepBehavior.Gate     },
  { phaseName: 'Design',      name: 'Design',                      behavior: WorkflowStepBehavior.Plain    },
  { phaseName: 'Design',      name: 'Pending Design Review',       behavior: WorkflowStepBehavior.Gate     },
  { phaseName: 'Design',      name: 'Design Review',               behavior: WorkflowStepBehavior.Plain    },
  { phaseName: 'Design',      name: 'Pending Fix Design Comments', behavior: WorkflowStepBehavior.Gate     },
  { phaseName: 'Design',      name: 'Fix Design Comments',         behavior: WorkflowStepBehavior.Plain    },
  { phaseName: 'Development', name: 'Pending Development',         behavior: WorkflowStepBehavior.Gate     },
  { phaseName: 'Development', name: 'Development',                 behavior: WorkflowStepBehavior.Plain    },
  { phaseName: 'Development', name: 'Pending PR Review',           behavior: WorkflowStepBehavior.Gate     },
  { phaseName: 'Development', name: 'PR Review',                   behavior: WorkflowStepBehavior.Plain    },
  { phaseName: 'Development', name: 'Pending Fix Review Comments', behavior: WorkflowStepBehavior.Gate     },
  { phaseName: 'Development', name: 'Fix Review Comments',         behavior: WorkflowStepBehavior.Plain    },
  { phaseName: 'Demo',        name: 'Pending Demo',                behavior: WorkflowStepBehavior.Gate     },
  { phaseName: 'Demo',        name: 'Demo',                        behavior: WorkflowStepBehavior.Plain    },
  { phaseName: 'Done',        name: 'Pending Deployment',          behavior: WorkflowStepBehavior.Gate     },
  { phaseName: 'Done',        name: 'Deployed',                    behavior: WorkflowStepBehavior.Terminal },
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
  for (let i = 0; i < STEPS.length; i++) {
    const s = STEPS[i];
    const saved = await manager.save(WorkflowStep, manager.create(WorkflowStep, {
      workflowVersionId: version.id,
      workflowPhaseId: phaseIdByName.get(s.phaseName)!,
      name: s.name, behaviorKind: s.behavior, position: i,
      config: {},
    }));
    stepIdByName.set(s.name, saved.id);
  }

  // Forward connections between consecutive steps
  const stepIds = STEPS.map(s => stepIdByName.get(s.name)!);
  for (let i = 0; i < stepIds.length - 1; i++) {
    await manager.save(WorkflowConnection, manager.create(WorkflowConnection, {
      workflowVersionId: version.id,
      fromStepId: stepIds[i], toStepId: stepIds[i + 1],
    }));
  }
  // Backward loops for re-review
  for (const [from, to, label] of [
    ['Fix Design Comments', 'Design Review', 'Send back for review'],
    ['Fix Review Comments', 'PR Review',     'Send back for PR review'],
  ] as const) {
    await manager.save(WorkflowConnection, manager.create(WorkflowConnection, {
      workflowVersionId: version.id,
      fromStepId: stepIdByName.get(from)!, toStepId: stepIdByName.get(to)!,
      label,
    }));
  }
  // Backward connection: Demo → Development (rejected demo)
  await manager.save(WorkflowConnection, manager.create(WorkflowConnection, {
    workflowVersionId: version.id,
    fromStepId: stepIdByName.get('Demo')!, toStepId: stepIdByName.get('Development')!,
    label: 'Reject to dev',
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
