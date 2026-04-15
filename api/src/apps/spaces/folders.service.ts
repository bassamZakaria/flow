import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Folder } from '@/data-service/entities/folder.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { SpacesService } from './spaces.service';
import { CreateFolderDto, UpdateFolderDto } from './dtos/space.dto';

@Injectable()
export class FoldersService {
  constructor(
    @InjectRepository(Folder) private readonly folderRepo: Repository<Folder>,
    private readonly spacesService: SpacesService,
  ) {}

  async create(spaceUuid: string, dto: CreateFolderDto): Promise<Folder> {
    const space = await this.spacesService.findByUuid(spaceUuid);

    const maxPos = await this.folderRepo
      .createQueryBuilder('f')
      .select('MAX(f.position)', 'max')
      .where('f.space_id = :id', { id: space.id })
      .getRawOne<{ max: number | null }>();

    return this.folderRepo.save(
      this.folderRepo.create({
        spaceId: space.id,
        name: dto.name,
        description: dto.description ?? null,
        position: (maxPos?.max ?? -1) + 1,
      }),
    );
  }

  async listForSpace(spaceUuid: string): Promise<Folder[]> {
    const space = await this.spacesService.findByUuid(spaceUuid);
    return this.folderRepo.find({
      where: { spaceId: space.id },
      order: { position: 'ASC' },
    });
  }

  async findByUuid(uuid: string): Promise<Folder> {
    const folder = await this.folderRepo.findOne({ where: { uuid } });
    if (!folder) ExceptionUtility.notFound('Folder', uuid);
    return folder!;
  }

  async update(uuid: string, dto: UpdateFolderDto): Promise<Folder> {
    const folder = await this.findByUuid(uuid);
    Object.assign(folder, dto);
    return this.folderRepo.save(folder);
  }

  async remove(uuid: string): Promise<void> {
    const folder = await this.findByUuid(uuid);
    await this.folderRepo.softRemove(folder);
  }
}
