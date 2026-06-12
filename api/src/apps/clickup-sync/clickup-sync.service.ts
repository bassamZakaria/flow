import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { WorkspaceClickupIntegration } from '@/data-service/entities/clickup-sync/workspace-clickup-integration.entity';
import { ClickupListMapping } from '@/data-service/entities/clickup-sync/clickup-list-mapping.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { TaskOverallStatus } from '@/common/enums/domain.enums';
import { ClickUpMapperService } from '@/apps/import/clickup-mapper.service';
import { ImportResult } from '@/apps/import/types/clickup-import.types';
import { ClickupApiClient, ClickupApiError, CuList } from './clickup-api.client';
import { mapClickupStatus } from './clickup-sync.utils';

export interface IntegrationStatus {
  connected: boolean;
  clickupTeamName?: string;
  lastSyncAt?: Date | null;
  authError?: boolean;
}

export interface HierarchySpace {
  id: string;
  name: string;
  folders: Array<{ id: string; name: string; lists: Array<{ id: string; name: string }> }>;
  lists: Array<{ id: string; name: string }>;
}

export interface MappingView {
  uuid: string;
  clickupListId: string;
  clickupListName: string;
  projectUuid: string;
  projectName: string;
  statusOverrides: Record<string, TaskOverallStatus>;
}

export interface MappingStatusView {
  name: string;
  type: string;
  effective: TaskOverallStatus;
  overridden: boolean;
}

function emptyImportResult(): ImportResult {
  return {
    counts: {
      users: { created: 0, updated: 0 },
      workspaces: { created: 0, updated: 0 },
      projects: { created: 0, updated: 0 },
      tasks: { created: 0, updated: 0 },
      comments: { created: 0, updated: 0 },
      timeEntries: { created: 0, updated: 0 },
    },
    errors: [],
  };
}

@Injectable()
export class ClickupSyncService {
  constructor(
    @InjectRepository(WorkspaceClickupIntegration)
    private readonly integrationRepo: Repository<WorkspaceClickupIntegration>,
    @InjectRepository(ClickupListMapping)
    private readonly mappingRepo: Repository<ClickupListMapping>,
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,
    private readonly api: ClickupApiClient,
    private readonly mapper: ClickUpMapperService,
    private readonly dataSource: DataSource,
  ) {}

  async requireIntegration(workspaceId: number): Promise<WorkspaceClickupIntegration> {
    const integration = await this.integrationRepo.findOne({ where: { workspaceId } });
    if (!integration) ExceptionUtility.notFound('ClickUp integration');
    return integration;
  }

  private async requireUsableIntegration(workspaceId: number): Promise<WorkspaceClickupIntegration> {
    const integration = await this.requireIntegration(workspaceId);
    if (integration.authError) {
      ExceptionUtility.badRequest('ClickUp token is no longer valid — reconnect the integration');
    }
    return integration;
  }

  /** Wrap a ClickUp call; a 401 flips the integration into authError state. */
  async withAuthGuard<T>(integration: WorkspaceClickupIntegration, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ClickupApiError && err.status === 401) {
        integration.authError = true;
        await this.integrationRepo.save(integration);
        ExceptionUtility.badRequest('ClickUp rejected the API token — reconnect the integration');
      }
      throw err;
    }
  }

  async getIntegration(workspaceId: number): Promise<IntegrationStatus> {
    const integration = await this.integrationRepo.findOne({ where: { workspaceId } });
    if (!integration) return { connected: false };
    return {
      connected: true,
      clickupTeamName: integration.clickupTeamName,
      lastSyncAt: integration.lastSyncAt ?? null,
      authError: integration.authError,
    };
  }

  async saveIntegration(workspaceId: number, apiToken: string): Promise<IntegrationStatus> {
    let teams: Array<{ id: string; name: string }>;
    try {
      teams = await this.api.getAuthorizedTeams(apiToken);
    } catch (err) {
      if (err instanceof ClickupApiError && (err.status === 401 || err.status === 403)) {
        ExceptionUtility.badRequest('ClickUp rejected the API token');
      }
      throw err;
    }
    if (!teams.length) ExceptionUtility.badRequest('The token has no ClickUp workspaces');

    const existing = await this.integrationRepo.findOne({ where: { workspaceId } });
    const integration = existing ?? this.integrationRepo.create({ workspaceId });
    integration.apiToken = apiToken;
    integration.clickupTeamId = teams[0].id;
    integration.clickupTeamName = teams[0].name;
    integration.authError = false;
    await this.integrationRepo.save(integration);
    return this.getIntegration(workspaceId);
  }

  async deleteIntegration(workspaceId: number): Promise<void> {
    const integration = await this.requireIntegration(workspaceId);
    await this.integrationRepo.remove(integration);
  }

  async getHierarchy(workspaceId: number): Promise<HierarchySpace[]> {
    const integration = await this.requireUsableIntegration(workspaceId);
    return this.withAuthGuard(integration, async () => {
      const spaces = await this.api.getSpaces(integration.apiToken, integration.clickupTeamId);
      const result: HierarchySpace[] = [];
      for (const space of spaces) {
        const [folders, lists] = await Promise.all([
          this.api.getFolders(integration.apiToken, space.id),
          this.api.getFolderlessLists(integration.apiToken, space.id),
        ]);
        result.push({
          id: space.id,
          name: space.name,
          folders: folders.map((f) => ({
            id: f.id,
            name: f.name,
            lists: (f.lists ?? []).map((l) => ({ id: l.id, name: l.name })),
          })),
          lists: lists.map((l) => ({ id: l.id, name: l.name })),
        });
      }
      return result;
    });
  }

  async listMappings(workspaceId: number): Promise<MappingView[]> {
    const integration = await this.integrationRepo.findOne({ where: { workspaceId } });
    if (!integration) return [];
    const mappings = await this.mappingRepo.find({
      where: { integrationId: integration.id },
      relations: { project: true },
      order: { id: 'ASC' },
    });
    return mappings.map((m) => ({
      uuid: m.uuid,
      clickupListId: m.clickupListId,
      clickupListName: m.clickupListName,
      projectUuid: m.project.uuid,
      projectName: m.project.name,
      statusOverrides: m.statusOverrides,
    }));
  }

  async createMapping(
    workspaceId: number,
    dto: { clickupListId: string; clickupListName: string; projectUuid?: string },
  ): Promise<MappingView> {
    const integration = await this.requireUsableIntegration(workspaceId);

    const duplicate = await this.mappingRepo.findOne({
      where: { integrationId: integration.id, clickupListId: dto.clickupListId },
    });
    if (duplicate) ExceptionUtility.conflict('This ClickUp list is already mapped');

    let projectId: number;
    if (dto.projectUuid) {
      const project = await this.projectRepo.findOne({
        where: { uuid: dto.projectUuid, workspaceId },
      });
      if (!project) ExceptionUtility.notFound('Project', dto.projectUuid);
      projectId = project.id;
    } else {
      projectId = await this.dataSource.transaction((manager) =>
        this.mapper.upsertProject(
          manager,
          {
            id: `list-${dto.clickupListId}`,
            workspaceId: '__default__',
            name: dto.clickupListName,
          },
          new Map([['__default__', workspaceId]]),
          emptyImportResult(),
        ),
      );
    }

    const mapping = await this.mappingRepo.save(
      this.mappingRepo.create({
        integrationId: integration.id,
        clickupListId: dto.clickupListId,
        clickupListName: dto.clickupListName,
        projectId,
        statusOverrides: {},
      }),
    );
    const withProject = await this.mappingRepo.findOneOrFail({
      where: { id: mapping.id },
      relations: { project: true },
    });
    return {
      uuid: withProject.uuid,
      clickupListId: withProject.clickupListId,
      clickupListName: withProject.clickupListName,
      projectUuid: withProject.project.uuid,
      projectName: withProject.project.name,
      statusOverrides: withProject.statusOverrides,
    };
  }

  async updateMapping(
    workspaceId: number,
    mappingUuid: string,
    dto: { statusOverrides: Record<string, string> },
  ): Promise<MappingView> {
    const mapping = await this.requireMapping(workspaceId, mappingUuid);
    const valid = new Set<string>(Object.values(TaskOverallStatus));
    const normalized: Record<string, TaskOverallStatus> = {};
    for (const [key, value] of Object.entries(dto.statusOverrides ?? {})) {
      if (!valid.has(value)) {
        ExceptionUtility.badRequest(`"${value}" is not a valid Flow status`);
      }
      normalized[key.toLowerCase()] = value as TaskOverallStatus;
    }
    mapping.statusOverrides = normalized;
    await this.mappingRepo.save(mapping);
    return {
      uuid: mapping.uuid,
      clickupListId: mapping.clickupListId,
      clickupListName: mapping.clickupListName,
      projectUuid: mapping.project.uuid,
      projectName: mapping.project.name,
      statusOverrides: mapping.statusOverrides,
    };
  }

  async deleteMapping(workspaceId: number, mappingUuid: string): Promise<void> {
    const mapping = await this.requireMapping(workspaceId, mappingUuid);
    await this.mappingRepo.remove(mapping);
  }

  async getMappingStatuses(workspaceId: number, mappingUuid: string): Promise<MappingStatusView[]> {
    const integration = await this.requireUsableIntegration(workspaceId);
    const mapping = await this.requireMapping(workspaceId, mappingUuid);
    const list: CuList = await this.withAuthGuard(integration, () =>
      this.api.getList(integration.apiToken, mapping.clickupListId),
    );
    return (list.statuses ?? []).map((s) => ({
      name: s.status,
      type: s.type,
      effective: mapClickupStatus(s, mapping.statusOverrides),
      overridden: s.status.toLowerCase() in mapping.statusOverrides,
    }));
  }

  private async requireMapping(workspaceId: number, mappingUuid: string): Promise<ClickupListMapping> {
    const integration = await this.requireIntegration(workspaceId);
    const mapping = await this.mappingRepo.findOne({
      where: { uuid: mappingUuid, integrationId: integration.id },
      relations: { project: true },
    });
    if (!mapping) ExceptionUtility.notFound('ClickUp list mapping', mappingUuid);
    return mapping;
  }
}
