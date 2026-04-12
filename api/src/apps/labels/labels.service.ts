import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Label } from '@/data-service/entities/label/label.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CreateLabelDto, UpdateLabelDto } from './dtos/label.dto';

@Injectable()
export class LabelsService {
  constructor(
    @InjectRepository(Label) private readonly labelRepo: Repository<Label>,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async create(workspaceUuid: string, dto: CreateLabelDto): Promise<Label> {
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    return this.labelRepo.save(
      this.labelRepo.create({
        workspaceId: workspace.id,
        name: dto.name,
        color: dto.color ?? '#6366F1',
      }),
    );
  }

  async listForWorkspace(workspaceUuid: string): Promise<Label[]> {
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    return this.labelRepo.find({
      where: { workspaceId: workspace.id },
      order: { name: 'ASC' },
    });
  }

  async findByUuid(uuid: string): Promise<Label> {
    const label = await this.labelRepo.findOne({ where: { uuid } });
    if (!label) ExceptionUtility.notFound('Label', uuid);
    return label!;
  }

  async findByUuids(uuids: string[]): Promise<Label[]> {
    if (uuids.length === 0) return [];
    return this.labelRepo.find({ where: { uuid: In(uuids) } });
  }

  async update(uuid: string, dto: UpdateLabelDto): Promise<Label> {
    const label = await this.findByUuid(uuid);
    Object.assign(label, dto);
    return this.labelRepo.save(label);
  }

  async remove(uuid: string): Promise<void> {
    const label = await this.findByUuid(uuid);
    await this.labelRepo.remove(label);
  }
}
