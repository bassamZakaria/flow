import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProjectList } from '@/data-service/entities/project/project-list.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ProjectsService } from './projects.service';

@Injectable()
export class ProjectListsService {
  constructor(
    @InjectRepository(ProjectList) private readonly listRepo: Repository<ProjectList>,
    private readonly projectsService: ProjectsService,
  ) {}

  async create(projectUuid: string, data: { name: string; description?: string; color?: string }): Promise<ProjectList> {
    const project = await this.projectsService.findByUuid(projectUuid);
    const maxPos = await this.listRepo
      .createQueryBuilder('l')
      .select('MAX(l.position)', 'max')
      .where('l.project_id = :id', { id: project.id })
      .getRawOne<{ max: number | null }>();

    return this.listRepo.save(
      this.listRepo.create({
        projectId: project.id,
        name: data.name,
        description: data.description ?? null,
        position: (maxPos?.max ?? -1) + 1,
        color: data.color ?? '#6366F1',
      }),
    );
  }

  async listForProject(projectUuid: string): Promise<ProjectList[]> {
    const project = await this.projectsService.findByUuid(projectUuid);
    return this.listRepo.find({
      where: { projectId: project.id },
      order: { position: 'ASC' },
    });
  }

  async findByUuid(uuid: string): Promise<ProjectList> {
    const list = await this.listRepo.findOne({ where: { uuid } });
    if (!list) ExceptionUtility.notFound('ProjectList', uuid);
    return list!;
  }

  async update(uuid: string, data: { name?: string; description?: string; color?: string; position?: number }): Promise<ProjectList> {
    const list = await this.findByUuid(uuid);
    Object.assign(list, data);
    return this.listRepo.save(list);
  }

  async remove(uuid: string): Promise<void> {
    const list = await this.findByUuid(uuid);
    await this.listRepo.remove(list);
  }
}
