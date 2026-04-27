import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@Injectable()
export class WorkflowAssignmentsService {
  constructor(
    @InjectRepository(Workflow) private readonly workflows: Repository<Workflow>,
    @InjectRepository(WorkflowAssignment) private readonly assignments: Repository<WorkflowAssignment>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
  ) {}

  async getForProject(projectUuid: string): Promise<WorkflowAssignment | null> {
    const project = await this.projects.findOne({ where: { uuid: projectUuid } });
    if (!project) ExceptionUtility.notFound('Project not found');
    return this.assignments.findOne({
      where: { projectId: project!.id },
      relations: { workflow: true, workflowVersion: true },
    });
  }

  async assign(projectUuid: string, workflowUuid: string, actorId: number | null): Promise<WorkflowAssignment> {
    const project = await this.projects.findOne({ where: { uuid: projectUuid } });
    if (!project) ExceptionUtility.notFound('Project not found');
    const workflow = await this.workflows.findOne({ where: { uuid: workflowUuid } });
    if (!workflow) ExceptionUtility.notFound('Workflow not found');
    if (!workflow!.currentVersionId) ExceptionUtility.badRequest('Workflow has no published version');

    const existing = await this.assignments.findOne({ where: { projectId: project!.id } });
    if (existing) {
      existing.workflowId = workflow!.id;
      existing.workflowVersionId = workflow!.currentVersionId!;
      existing.assignedById = actorId;
      return this.assignments.save(existing);
    }
    const created = this.assignments.create({
      projectId: project!.id, workflowId: workflow!.id,
      workflowVersionId: workflow!.currentVersionId!, assignedById: actorId,
    });
    return this.assignments.save(created);
  }

  async unassign(projectUuid: string): Promise<void> {
    const project = await this.projects.findOne({ where: { uuid: projectUuid } });
    if (!project) ExceptionUtility.notFound('Project not found');
    const inFlight = await this.tasks.count({
      where: { projectId: project!.id },
    });
    // (We approximate "in-flight" as any non-deleted task; refine in a later task if needed.)
    if (inFlight > 0) {
      const linked = await this.tasks.createQueryBuilder('t')
        .where('t.projectId = :pid', { pid: project!.id })
        .andWhere('t.workflowVersionId IS NOT NULL')
        .getCount();
      if (linked > 0) ExceptionUtility.badRequest('Project has tasks bound to a workflow version; cannot unassign');
    }
    await this.assignments.delete({ projectId: project!.id });
  }
}
