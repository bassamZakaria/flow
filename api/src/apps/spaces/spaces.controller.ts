import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SpacesService } from './spaces.service';
import { FoldersService } from './folders.service';
import { CreateSpaceDto, UpdateSpaceDto, CreateFolderDto, UpdateFolderDto } from './dtos/space.dto';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { Project } from '@/data-service/entities/project/project.entity';
import { Folder } from '@/data-service/entities/folder.entity';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';

@ApiTags('spaces')
@Controller()
export class SpacesController {
  constructor(
    private readonly spacesService: SpacesService,
    private readonly foldersService: FoldersService,
    @InjectRepository(Project) private readonly projectRepo: Repository<Project>,
    @InjectRepository(Folder) private readonly folderRepo: Repository<Folder>,
    private readonly allowlists: AllowlistsService,
  ) {}

  // ---------- Spaces ----------

  @Post('workspaces/:workspaceUuid/spaces')
  @RequirePermission(PermissionKey.SpacesCreate)
  create(
    @Param('workspaceUuid') workspaceUuid: string,
    @Body() dto: CreateSpaceDto,
  ) {
    dto.workspaceUuid = workspaceUuid;
    return this.spacesService.create(dto);
  }

  @Get('workspaces/:workspaceUuid/spaces')
  listForWorkspace(
    @Param('workspaceUuid') workspaceUuid: string,
    @Query() dto: PaginationDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.spacesService.listForWorkspace(
      workspaceUuid,
      dto,
      user ? { email: user.email, role: user.workspaceRole } : undefined,
    );
  }

  @Get('spaces/:uuid')
  findOne(@Param('uuid') uuid: string) {
    return this.spacesService.findByUuid(uuid);
  }

  @Patch('spaces/:uuid')
  @RequirePermission(PermissionKey.SpacesEdit)
  update(@Param('uuid') uuid: string, @Body() dto: UpdateSpaceDto) {
    return this.spacesService.update(uuid, dto);
  }

  @Delete('spaces/:uuid')
  @HttpCode(204)
  @RequirePermission(PermissionKey.SpacesEdit)
  async remove(@Param('uuid') uuid: string) {
    await this.spacesService.remove(uuid);
    return null;
  }

  // ---------- Folders ----------

  @Post('spaces/:spaceUuid/folders')
  @RequirePermission(PermissionKey.FoldersCreate)
  createFolder(
    @Param('spaceUuid') spaceUuid: string,
    @Body() dto: CreateFolderDto,
  ) {
    return this.foldersService.create(spaceUuid, dto);
  }

  @Get('spaces/:spaceUuid/folders')
  listFolders(@Param('spaceUuid') spaceUuid: string) {
    return this.foldersService.listForSpace(spaceUuid);
  }

  @Get('folders/:uuid')
  findFolder(@Param('uuid') uuid: string) {
    return this.foldersService.findByUuid(uuid);
  }

  @Patch('folders/:uuid')
  updateFolder(@Param('uuid') uuid: string, @Body() dto: UpdateFolderDto) {
    return this.foldersService.update(uuid, dto);
  }

  @Delete('folders/:uuid')
  @HttpCode(204)
  async removeFolder(@Param('uuid') uuid: string) {
    await this.foldersService.remove(uuid);
    return null;
  }

  // ---------- Hierarchy ----------

  @Get('workspaces/:workspaceUuid/hierarchy')
  async getHierarchy(
    @Param('workspaceUuid') workspaceUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    // Fetch all spaces (unpaginated for the tree)
    const { items: spaces } = await this.spacesService.listForWorkspace(
      workspaceUuid,
      Object.assign(new PaginationDto(), { page: 1, pageSize: 100 }),
      user ? { email: user.email, role: user.workspaceRole } : undefined,
    );

    const spaceIds = spaces.map((s) => s.id);
    if (spaceIds.length === 0) {
      return { spaces: [] };
    }

    // Fetch all folders for these spaces
    const folders = await this.folderRepo.find({
      where: spaceIds.map((id) => ({ spaceId: id })),
      order: { position: 'ASC' },
    });

    // Fetch all projects belonging to these spaces
    const hidden = new Set(await this.allowlists.hiddenProjectIdsFor(user));
    const projects = (
      await this.projectRepo.find({
        where: spaceIds.map((id) => ({ spaceId: id })),
        order: { createdAt: 'DESC' },
      })
    ).filter((p) => !hidden.has(p.id));

    // Build lookup maps
    const foldersBySpace = new Map<number, typeof folders>();
    for (const f of folders) {
      const arr = foldersBySpace.get(f.spaceId) ?? [];
      arr.push(f);
      foldersBySpace.set(f.spaceId, arr);
    }

    const projectsByFolder = new Map<number, typeof projects>();
    const folderlessProjectsBySpace = new Map<number, typeof projects>();
    for (const p of projects) {
      if (p.folderId) {
        const arr = projectsByFolder.get(p.folderId) ?? [];
        arr.push(p);
        projectsByFolder.set(p.folderId, arr);
      } else if (p.spaceId) {
        const arr = folderlessProjectsBySpace.get(p.spaceId) ?? [];
        arr.push(p);
        folderlessProjectsBySpace.set(p.spaceId, arr);
      }
    }

    return {
      spaces: spaces.map((space) => ({
        uuid: space.uuid,
        name: space.name,
        color: space.color,
        icon: space.icon,
        position: space.position,
        folders: (foldersBySpace.get(space.id) ?? []).map((folder) => ({
          uuid: folder.uuid,
          name: folder.name,
          description: folder.description,
          position: folder.position,
          projects: (projectsByFolder.get(folder.id) ?? []).map((p) => ({
            uuid: p.uuid,
            name: p.name,
            key: p.key,
            color: p.color,
            status: p.status,
          })),
        })),
        projects: (folderlessProjectsBySpace.get(space.id) ?? []).map((p) => ({
          uuid: p.uuid,
          name: p.name,
          key: p.key,
          color: p.color,
          status: p.status,
        })),
      })),
    };
  }
}
