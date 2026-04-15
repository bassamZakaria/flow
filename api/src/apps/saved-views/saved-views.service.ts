import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Not, Repository } from 'typeorm';
import { SavedView } from '@/data-service/entities/saved-view.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ProjectsService } from '../projects/projects.service';
import { CreateSavedViewDto, UpdateSavedViewDto } from './dtos/saved-view.dto';

@Injectable()
export class SavedViewsService {
  constructor(
    @InjectRepository(SavedView) private readonly viewRepo: Repository<SavedView>,
    private readonly projectsService: ProjectsService,
  ) {}

  async create(projectUuid: string, dto: CreateSavedViewDto): Promise<SavedView> {
    const project = await this.projectsService.findByUuid(projectUuid);

    if (dto.isDefault) {
      await this.unsetDefaultForProject(project.id);
    }

    return this.viewRepo.save(
      this.viewRepo.create({
        projectId: project.id,
        name: dto.name,
        filters: dto.filters,
        description: dto.description ?? null,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        isDefault: dto.isDefault ?? false,
      }),
    );
  }

  async listForProject(projectUuid: string): Promise<SavedView[]> {
    const project = await this.projectsService.findByUuid(projectUuid);
    return this.viewRepo.find({
      where: { projectId: project.id } as FindOptionsWhere<SavedView>,
      order: { isDefault: 'DESC', name: 'ASC' },
    });
  }

  async findByUuid(uuid: string): Promise<SavedView> {
    const view = await this.viewRepo.findOne({ where: { uuid } as FindOptionsWhere<SavedView> });
    if (!view) ExceptionUtility.notFound('SavedView', uuid);
    return view!;
  }

  async update(uuid: string, dto: UpdateSavedViewDto): Promise<SavedView> {
    const view = await this.findByUuid(uuid);

    if (dto.isDefault) {
      await this.unsetDefaultForProject(view.projectId, view.id);
    }

    Object.assign(view, dto);
    return this.viewRepo.save(view);
  }

  async remove(uuid: string): Promise<void> {
    const view = await this.findByUuid(uuid);
    await this.viewRepo.remove(view);
  }

  private async unsetDefaultForProject(projectId: number, excludeId?: number): Promise<void> {
    const where: FindOptionsWhere<SavedView> = { projectId, isDefault: true } as FindOptionsWhere<SavedView>;
    if (excludeId) {
      (where as Record<string, unknown>).id = Not(excludeId);
    }
    await this.viewRepo.update(where, { isDefault: false });
  }
}
