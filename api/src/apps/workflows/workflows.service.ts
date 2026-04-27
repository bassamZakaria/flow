import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { WorkflowStatus } from '@/common/enums/workflow.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@Injectable()
export class WorkflowsService {
  constructor(
    @InjectRepository(Workflow) private readonly workflows: Repository<Workflow>,
    @InjectRepository(WorkflowAssignment) private readonly assignments: Repository<WorkflowAssignment>,
  ) {}

  async list(workspaceId: number, filter: { status?: WorkflowStatus; includeSystem?: boolean } = {}): Promise<Workflow[]> {
    const qb = this.workflows.createQueryBuilder('w').where('w.workspaceId = :workspaceId', { workspaceId });
    if (filter.status) qb.andWhere('w.status = :status', { status: filter.status });
    if (filter.includeSystem === false) qb.andWhere('w.isSystem = false');
    return qb.orderBy('w.createdAt', 'DESC').getMany();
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

  async getByUuid(workspaceId: number, uuid: string): Promise<Workflow> {
    const wf = await this.workflows.findOne({ where: { uuid, workspaceId } });
    if (!wf) ExceptionUtility.notFound('Workflow not found');
    return wf!;
  }

  async patch(
    workspaceId: number, uuid: string,
    patch: { name?: string; description?: string | null; color?: string; status?: WorkflowStatus },
  ): Promise<Workflow> {
    const wf = await this.getByUuid(workspaceId, uuid);
    if (patch.name !== undefined) wf.name = patch.name;
    if (patch.description !== undefined) wf.description = patch.description;
    if (patch.color !== undefined) wf.color = patch.color;
    if (patch.status !== undefined) wf.status = patch.status;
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
