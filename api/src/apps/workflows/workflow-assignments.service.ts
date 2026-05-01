import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { WorkflowVersionStatus } from '@/common/enums/workflow.enums';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@Injectable()
export class WorkflowAssignmentsService {
  constructor(
    @InjectRepository(Workflow) private readonly workflows: Repository<Workflow>,
    @InjectRepository(WorkflowVersion) private readonly versions: Repository<WorkflowVersion>,
    @InjectRepository(WorkflowAssignment) private readonly assignments: Repository<WorkflowAssignment>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
  ) {}

  async getForProject(projectUuid: string): Promise<WorkflowAssignment | null> {
    const project = await this.projects.findOne({ where: { uuid: projectUuid } });
    if (!project) ExceptionUtility.notFound('Project not found');
    const assignment = await this.assignments.findOne({
      where: { projectId: project!.id },
      relations: { workflow: true, workflowVersion: true },
    });
    if (assignment?.workflow?.currentVersionId) {
      const currentVersion = await this.versions.findOne({
        where: { id: assignment.workflow.currentVersionId },
      });
      (assignment.workflow as Workflow & { currentVersion?: typeof currentVersion }).currentVersion =
        currentVersion ?? null;
    }
    return assignment;
  }

  async assign(
    projectUuid: string,
    workflowUuid: string,
    actorId: number | null,
    workflowVersionUuid?: string,
  ): Promise<WorkflowAssignment> {
    const project = await this.projects.findOne({ where: { uuid: projectUuid } });
    if (!project) ExceptionUtility.notFound('Project not found');
    const workflow = await this.workflows.findOne({ where: { uuid: workflowUuid } });
    if (!workflow) ExceptionUtility.notFound('Workflow not found');

    let versionId: number;
    if (workflowVersionUuid) {
      const v = await this.versions.findOne({ where: { uuid: workflowVersionUuid } });
      if (!v) ExceptionUtility.notFound('Workflow version not found');
      if (v!.workflowId !== workflow!.id) {
        ExceptionUtility.badRequest('Workflow version does not belong to the selected workflow');
      }
      if (v!.status !== WorkflowVersionStatus.Published) {
        ExceptionUtility.badRequest('Only published versions can be assigned to a project');
      }
      versionId = v!.id;
    } else {
      if (!workflow!.currentVersionId) ExceptionUtility.badRequest('Workflow has no published version');
      versionId = workflow!.currentVersionId!;
    }

    const existing = await this.assignments.findOne({ where: { projectId: project!.id } });
    if (existing) {
      existing.workflowId = workflow!.id;
      existing.workflowVersionId = versionId;
      existing.assignedById = actorId;
      return this.assignments.save(existing);
    }
    const created = this.assignments.create({
      projectId: project!.id, workflowId: workflow!.id,
      workflowVersionId: versionId, assignedById: actorId,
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
