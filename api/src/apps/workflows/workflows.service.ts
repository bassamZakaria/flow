import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { WorkflowStatus } from '@/common/enums/workflow.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@Injectable()
export class WorkflowsService {
  constructor(
    @InjectRepository(Workflow) private readonly workflows: Repository<Workflow>,
    @InjectRepository(WorkflowVersion) private readonly versions: Repository<WorkflowVersion>,
    @InjectRepository(WorkflowAssignment) private readonly assignments: Repository<WorkflowAssignment>,
  ) {}

  async list(workspaceId: number, filter: { status?: WorkflowStatus; includeSystem?: boolean } = {}): Promise<Array<Workflow & { currentVersion?: WorkflowVersion | null }>> {
    const qb = this.workflows.createQueryBuilder('w').where('w.workspaceId = :workspaceId', { workspaceId });
    if (filter.status) qb.andWhere('w.status = :status', { status: filter.status });
    if (filter.includeSystem === false) qb.andWhere('w.isSystem = false');
    const rows = await qb.orderBy('w.createdAt', 'DESC').getMany();
    const versionIds = rows.map(r => r.currentVersionId).filter((v): v is number => !!v);
    const versions = versionIds.length
      ? await this.versions.find({ where: { id: In(versionIds) } })
      : [];
    const byId = new Map(versions.map(v => [v.id, v]));
    return rows.map(r => Object.assign(r, { currentVersion: r.currentVersionId ? byId.get(r.currentVersionId) ?? null : null }));
  }

  async create(workspaceId: number, input: { name: string; description?: string; color?: string; createdById?: number }): Promise<Workflow> {
    const wf = this.workflows.create({
      workspaceId,
      name: input.name,
      description: input.description ?? null,
      color: input.color ?? '#6366F1',
      status: WorkflowStatus.Active,
      isSystem: false,
      createdById: input.createdById ?? null,
    });
    return this.workflows.save(wf);
  }

  async getByUuid(workspaceId: number, uuid: string): Promise<Workflow & { currentVersion?: WorkflowVersion | null }> {
    const wf = await this.workflows.findOne({ where: { uuid, workspaceId } });
    if (!wf) ExceptionUtility.notFound('Workflow not found');
    let currentVersion: WorkflowVersion | null = null;
    if (wf!.currentVersionId) {
      currentVersion = await this.versions.findOne({ where: { id: wf!.currentVersionId } });
    }
    return Object.assign(wf!, { currentVersion });
  }

  async patch(
    workspaceId: number, uuid: string,
    patch: { name?: string; description?: string | null; color?: string; status?: WorkflowStatus; enforceConnections?: boolean; autoMigrateOnPublish?: boolean },
  ): Promise<Workflow> {
    const wf = await this.getByUuid(workspaceId, uuid);
    if (patch.name !== undefined) wf.name = patch.name;
    if (patch.description !== undefined) wf.description = patch.description;
    if (patch.color !== undefined) wf.color = patch.color;
    if (patch.status !== undefined) wf.status = patch.status;
    if (patch.enforceConnections !== undefined) wf.enforceConnections = patch.enforceConnections;
    if (patch.autoMigrateOnPublish !== undefined) wf.autoMigrateOnPublish = patch.autoMigrateOnPublish;
    return this.workflows.save(wf);
  }

  async softDelete(workspaceId: number, uuid: string): Promise<void> {
    const wf = await this.getByUuid(workspaceId, uuid);
    if (wf.isSystem) ExceptionUtility.badRequest('System workflows cannot be deleted');
    const inUse = await this.assignments.count({ where: { workflowId: wf.id } });
    if (inUse > 0) ExceptionUtility.badRequest('Workflow is assigned to one or more projects');
    await this.workflows.softDelete(wf.id);
  }
}
