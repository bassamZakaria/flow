import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { WorkflowPhase } from '@/data-service/entities/workflow/workflow-phase.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowConnection } from '@/data-service/entities/workflow/workflow-connection.entity';
import { WorkflowVersionStatus, WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { WorkflowValidatorService, ValidationVersion } from './workflow-validator.service';
import { WorkflowMigrationService } from './workflow-migration.service';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskOverallStatus } from '@/common/enums/domain.enums';
import { Not, IsNull } from 'typeorm';

export interface WorkflowStepResponse extends WorkflowStep {
  phaseUuid: string;
}

export interface WorkflowConnectionResponse extends WorkflowConnection {
  fromStepUuid: string;
  toStepUuid: string;
}

export interface VersionTreeResponse {
  version: WorkflowVersion;
  phases: WorkflowPhase[];
  steps: WorkflowStepResponse[];
  connections: WorkflowConnectionResponse[];
}

export interface VersionTree extends VersionTreeResponse {}

export interface PhaseInput {
  uuid?: string;
  name: string;
  color: string;
  position: number;
}

export interface StepInput {
  uuid?: string;
  phaseUuid: string;
  name: string;
  behaviorKind: WorkflowStepBehavior;
  position: number;
  config?: Record<string, unknown>;
  canvasX?: number | null;
  canvasY?: number | null;
}

export interface ConnectionInput {
  uuid?: string;
  fromStepUuid: string;
  toStepUuid: string;
  label?: string | null;
}

export interface BulkUpsertInput {
  phases: PhaseInput[];
  steps: StepInput[];
  connections: ConnectionInput[];
}

@Injectable()
export class WorkflowVersionsService {
  private readonly logger = new Logger(WorkflowVersionsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Workflow) private readonly workflows: Repository<Workflow>,
    @InjectRepository(WorkflowVersion) private readonly versions: Repository<WorkflowVersion>,
    @InjectRepository(WorkflowPhase) private readonly phases: Repository<WorkflowPhase>,
    @InjectRepository(WorkflowStep) private readonly steps: Repository<WorkflowStep>,
    @InjectRepository(WorkflowConnection) private readonly connections: Repository<WorkflowConnection>,
    @InjectRepository(WorkflowAssignment) private readonly assignments: Repository<WorkflowAssignment>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectRepository(TaskLifecycleStep) private readonly lifecycleSteps: Repository<TaskLifecycleStep>,
    private readonly validator: WorkflowValidatorService,
    private readonly migration: WorkflowMigrationService,
  ) {}

  async listVersions(workspaceId: number, workflowUuid: string): Promise<WorkflowVersion[]> {
    const wf = await this.workflows.findOne({ where: { uuid: workflowUuid, workspaceId } });
    if (!wf) ExceptionUtility.notFound('Workflow not found');
    return this.versions.find({
      where: { workflowId: wf!.id },
      order: { versionNumber: 'DESC' },
    });
  }

  async getTree(workspaceId: number, versionUuid: string): Promise<VersionTree> {
    const version = await this.versions.findOne({ where: { uuid: versionUuid } });
    if (!version) ExceptionUtility.notFound('Workflow version not found');
    const wf = await this.workflows.findOne({ where: { id: version!.workflowId } });
    if (!wf || wf.workspaceId !== workspaceId) ExceptionUtility.notFound('Workflow version not found');

    const [phases, steps, connections] = await Promise.all([
      this.phases.find({ where: { workflowVersionId: version!.id }, order: { position: 'ASC' } }),
      this.steps.find({ where: { workflowVersionId: version!.id }, order: { position: 'ASC' } }),
      this.connections.find({ where: { workflowVersionId: version!.id } }),
    ]);
    const phaseUuidById = new Map(phases.map(p => [p.id, p.uuid]));
    const stepUuidById = new Map(steps.map(s => [s.id, s.uuid]));

    const stepsOut: WorkflowStepResponse[] = steps.flatMap(s => {
      const phaseUuid = phaseUuidById.get(s.workflowPhaseId);
      if (!phaseUuid) { this.logger.warn(`Step ${s.uuid} references unknown phase id ${s.workflowPhaseId}`); return []; }
      return [Object.assign(Object.create(Object.getPrototypeOf(s)), s, { phaseUuid }) as WorkflowStepResponse];
    });

    const connectionsOut: WorkflowConnectionResponse[] = connections.flatMap(c => {
      const fromStepUuid = stepUuidById.get(c.fromStepId);
      const toStepUuid = stepUuidById.get(c.toStepId);
      if (!fromStepUuid || !toStepUuid) { this.logger.warn(`Connection ${c.uuid} references unknown step id(s)`); return []; }
      return [Object.assign(Object.create(Object.getPrototypeOf(c)), c, { fromStepUuid, toStepUuid }) as WorkflowConnectionResponse];
    });

    return { version: version!, phases, steps: stepsOut, connections: connectionsOut };
  }

  async createDraft(workspaceId: number, workflowUuid: string, opts: { cloneFromVersionUuid?: string } = {}): Promise<WorkflowVersion> {
    const wf = await this.workflows.findOne({ where: { uuid: workflowUuid, workspaceId } });
    if (!wf) ExceptionUtility.notFound('Workflow not found');

    return this.dataSource.transaction(async (tx) => {
      const existingDraft = await tx.findOne(WorkflowVersion, {
        where: { workflowId: wf!.id, status: WorkflowVersionStatus.Draft },
        order: { versionNumber: 'DESC' },
      });
      if (existingDraft && !opts.cloneFromVersionUuid) {
        return existingDraft;
      }

      const last = await tx.findOne(WorkflowVersion, {
        where: { workflowId: wf!.id }, order: { versionNumber: 'DESC' },
      });
      const versionNumber = (last?.versionNumber ?? 0) + 1;
      const draft = await tx.save(WorkflowVersion, tx.create(WorkflowVersion, {
        workflowId: wf!.id, versionNumber,
        status: WorkflowVersionStatus.Draft,
      }));

      let effectiveCloneUuid = opts.cloneFromVersionUuid;
      if (!effectiveCloneUuid && wf!.currentVersionId) {
        const current = await tx.findOne(WorkflowVersion, { where: { id: wf!.currentVersionId } });
        if (current) effectiveCloneUuid = current.uuid;
      }

      if (effectiveCloneUuid) {
        const source = await tx.findOne(WorkflowVersion, { where: { uuid: effectiveCloneUuid } });
        if (!source) ExceptionUtility.notFound('Source version not found');
        const sourceWf = await tx.findOne(Workflow, { where: { id: source!.workflowId } });
        if (!sourceWf || sourceWf.workspaceId !== workspaceId) ExceptionUtility.notFound('Source version not found');
        const [srcPhases, srcSteps, srcConnections] = await Promise.all([
          tx.find(WorkflowPhase, { where: { workflowVersionId: source!.id } }),
          tx.find(WorkflowStep, { where: { workflowVersionId: source!.id } }),
          tx.find(WorkflowConnection, { where: { workflowVersionId: source!.id } }),
        ]);
        const phaseIdMap = new Map<number, number>();
        for (const p of srcPhases) {
          const np = await tx.save(WorkflowPhase, tx.create(WorkflowPhase, {
            workflowVersionId: draft.id, name: p.name, color: p.color, position: p.position,
          }));
          phaseIdMap.set(p.id, np.id);
        }
        const stepIdMap = new Map<number, number>();
        for (const s of srcSteps) {
          const ns = await tx.save(WorkflowStep, tx.create(WorkflowStep, {
            workflowVersionId: draft.id,
            workflowPhaseId: phaseIdMap.get(s.workflowPhaseId)!,
            name: s.name, behaviorKind: s.behaviorKind, position: s.position,
            config: s.config, canvasX: s.canvasX, canvasY: s.canvasY,
          }));
          stepIdMap.set(s.id, ns.id);
        }
        for (const c of srcConnections) {
          await tx.save(WorkflowConnection, tx.create(WorkflowConnection, {
            workflowVersionId: draft.id,
            fromStepId: stepIdMap.get(c.fromStepId)!,
            toStepId: stepIdMap.get(c.toStepId)!,
            label: c.label,
          }));
        }
      }
      return draft;
    });
  }

  async bulkUpsert(workspaceId: number, versionUuid: string, input: BulkUpsertInput): Promise<VersionTree> {
    const version = await this.versions.findOne({ where: { uuid: versionUuid } });
    if (!version) ExceptionUtility.notFound('Workflow version not found');
    const wf = await this.workflows.findOne({ where: { id: version!.workflowId } });
    if (!wf || wf.workspaceId !== workspaceId) ExceptionUtility.notFound('Workflow version not found');
    if (version!.status !== WorkflowVersionStatus.Draft) {
      ExceptionUtility.badRequest('Only Draft versions are editable');
    }

    await this.dataSource.transaction(async (tx) => {
      await tx.delete(WorkflowConnection, { workflowVersionId: version!.id });
      await tx.delete(WorkflowStep, { workflowVersionId: version!.id });
      await tx.delete(WorkflowPhase, { workflowVersionId: version!.id });

      const phaseUuidToId = new Map<string, number>();
      for (const p of input.phases) {
        const phaseUuid = p.uuid ?? uuidv4();
        const saved = await tx.save(WorkflowPhase, tx.create(WorkflowPhase, {
          workflowVersionId: version!.id,
          name: p.name, color: p.color, position: p.position, uuid: phaseUuid,
        }));
        phaseUuidToId.set(saved.uuid, saved.id);
      }

      const stepUuidToId = new Map<string, number>();
      for (const s of input.steps) {
        const phaseId = phaseUuidToId.get(s.phaseUuid);
        if (!phaseId) ExceptionUtility.badRequest(`Step references unknown phase uuid: ${s.phaseUuid}`);
        const stepUuid = s.uuid ?? uuidv4();
        const saved = await tx.save(WorkflowStep, tx.create(WorkflowStep, {
          workflowVersionId: version!.id,
          workflowPhaseId: phaseId!,
          name: s.name, behaviorKind: s.behaviorKind, position: s.position,
          config: s.config ?? {},
          canvasX: s.canvasX ?? null, canvasY: s.canvasY ?? null,
          uuid: stepUuid,
        }));
        stepUuidToId.set(saved.uuid, saved.id);
      }

      for (const c of input.connections) {
        const fromId = stepUuidToId.get(c.fromStepUuid);
        const toId = stepUuidToId.get(c.toStepUuid);
        if (!fromId || !toId) ExceptionUtility.badRequest('Connection references unknown step uuid');
        await tx.save(WorkflowConnection, tx.create(WorkflowConnection, {
          workflowVersionId: version!.id,
          fromStepId: fromId!, toStepId: toId!,
          label: c.label ?? null,
          uuid: c.uuid ?? uuidv4(),
        }));
      }
    });

    return this.getTree(workspaceId, versionUuid);
  }

  async publish(workspaceId: number, versionUuid: string, actorId: number | null): Promise<WorkflowVersion> {
    const tree = await this.getTree(workspaceId, versionUuid);
    const validation = this.validator.validate(this.toValidationVersion(tree));
    if (validation.errors.length > 0) {
      ExceptionUtility.badRequest(`Validation failed: ${validation.errors[0].message}`);
    }

    const published = await this.dataSource.transaction(async (tx) => {
      const version = await tx.findOne(WorkflowVersion, { where: { id: tree.version.id } });
      if (!version || version.status !== WorkflowVersionStatus.Draft) {
        ExceptionUtility.badRequest('Only Draft versions can be published');
      }

      await tx.update(
        WorkflowVersion,
        { workflowId: version!.workflowId, status: WorkflowVersionStatus.Published },
        { status: WorkflowVersionStatus.Archived },
      );

      version!.status = WorkflowVersionStatus.Published;
      version!.publishedAt = new Date();
      version!.publishedById = actorId;
      await tx.save(WorkflowVersion, version!);

      await tx.update(Workflow, { id: version!.workflowId }, { currentVersionId: version!.id });
      return version!;
    });

    const wf = await this.workflows.findOne({ where: { id: published.workflowId } });
    if (wf?.autoMigrateOnPublish) {
      await this.autoMigrateAssignedProjects(workspaceId, wf.id, published.uuid, published.id);
    }

    return published;
  }

  private async autoMigrateAssignedProjects(
    workspaceId: number,
    workflowId: number,
    targetVersionUuid: string,
    targetVersionId: number,
  ): Promise<void> {
    const targetSteps = await this.steps.find({ where: { workflowVersionId: targetVersionId } });
    const targetStepUuids = new Set(targetSteps.map(s => s.uuid));

    const assignments = await this.assignments.find({
      where: { workflowId },
      relations: { project: true },
    });

    for (const assignment of assignments) {
      if (assignment.workflowVersionId === targetVersionId) continue;

      const projectTasks = await this.tasks.find({
        where: {
          projectId: assignment.projectId,
          workflowVersionId: Not(IsNull()),
          overallStatus: Not(TaskOverallStatus.Done),
        },
      });

      const safeTaskUuids: string[] = [];
      for (const task of projectTasks) {
        if (task.workflowVersionId === targetVersionId) continue;
        const active = task.currentStepId
          ? await this.lifecycleSteps.findOne({
              where: { taskId: task.id, workflowStepId: task.currentStepId },
              relations: { workflowStep: true },
            })
          : null;
        const activeUuid = active?.workflowStep?.uuid ?? null;
        if (!activeUuid || targetStepUuids.has(activeUuid)) {
          safeTaskUuids.push(task.uuid);
        }
      }

      if (safeTaskUuids.length > 0) {
        try {
          await this.migration.migrateProjectTasks(
            workspaceId,
            assignment.project!.uuid,
            targetVersionUuid,
            safeTaskUuids,
          );
        } catch (err) {
          this.logger.warn(
            `Auto-migrate failed for project ${assignment.project!.uuid}: ${(err as Error).message}`,
          );
          continue;
        }
      }

      const allMigrated = safeTaskUuids.length === projectTasks.filter(t => t.workflowVersionId !== targetVersionId).length;
      if (allMigrated) {
        assignment.workflowVersionId = targetVersionId;
        await this.assignments.save(assignment);
      }
    }
  }

  async archive(workspaceId: number, versionUuid: string): Promise<WorkflowVersion> {
    const v = await this.versions.findOne({ where: { uuid: versionUuid } });
    if (!v) ExceptionUtility.notFound('Workflow version not found');
    const wf = await this.workflows.findOne({ where: { id: v!.workflowId } });
    if (!wf || wf.workspaceId !== workspaceId) ExceptionUtility.notFound('Workflow version not found');
    // Never archive the version the workflow is currently published on — that
    // would leave currentVersionId pointing at an Archived tree, and new tasks
    // would initialize from it. Publish a replacement first.
    if (wf.currentVersionId === v!.id) {
      ExceptionUtility.badRequest(
        'Cannot archive the currently published version. Publish a replacement version first.',
      );
    }
    v!.status = WorkflowVersionStatus.Archived;
    return this.versions.save(v!);
  }

  toValidationVersion(tree: VersionTree): ValidationVersion {
    const stepIdToUuid = new Map(tree.steps.map(s => [s.id, s.uuid]));
    const phaseIdToUuid = new Map(tree.phases.map(p => [p.id, p.uuid]));
    return {
      phases: tree.phases.map(p => ({ uuid: p.uuid, name: p.name })),
      steps: tree.steps.map(s => ({
        uuid: s.uuid, name: s.name, behaviorKind: s.behaviorKind,
        phaseUuid: phaseIdToUuid.get(s.workflowPhaseId)!,
        config: s.config ?? {},
      })),
      connections: tree.connections.map(c => ({
        fromUuid: stepIdToUuid.get(c.fromStepId)!,
        toUuid: stepIdToUuid.get(c.toStepId)!,
      })),
    };
  }
}
