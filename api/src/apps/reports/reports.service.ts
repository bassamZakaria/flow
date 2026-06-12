import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import Ajv, { ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

import { SavedReport } from '@/data-service/entities/report/saved-report.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { UsersService } from '../users/users.service';

import { REPORT_DEFINITIONS } from './definitions/registry';
import { ReportDefinition, ReportResult } from './definitions/types';
import { CreateSavedReportDto, UpdateSavedReportDto } from './dtos/saved-report.dto';

@Injectable()
export class ReportsService {
  private readonly definitionsByKey: Map<string, ReportDefinition>;
  private readonly validatorsByKey: Map<string, ValidateFunction>;
  private readonly ajv: Ajv;

  constructor(
    @InjectRepository(SavedReport) private readonly savedRepo: Repository<SavedReport>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly workspacesService: WorkspacesService,
    private readonly usersService: UsersService,
  ) {
    this.ajv = new Ajv({ useDefaults: true, allErrors: true, coerceTypes: true });
    addFormats(this.ajv);
    this.definitionsByKey = new Map(REPORT_DEFINITIONS.map((def) => [def.key, def]));
    this.validatorsByKey = new Map(
      REPORT_DEFINITIONS.map((def) => [def.key, this.ajv.compile(def.paramsSchema)]),
    );
  }

  listDefinitions(): ReportDefinition[] {
    return REPORT_DEFINITIONS;
  }

  async run(
    workspaceUuid: string,
    key: string,
    rawParams: Record<string, unknown> | undefined,
    userUuid?: string,
  ): Promise<ReportResult> {
    const definition = this.definitionsByKey.get(key);
    if (!definition) ExceptionUtility.notFound('Report definition', key);

    const params = { ...(definition.defaultParams ?? {}), ...(rawParams ?? {}) };
    const validate = this.validatorsByKey.get(key)!;
    if (!validate(params)) {
      const errors = (validate.errors ?? [])
        .map((e) => `${e.instancePath || '/'} ${e.message ?? ''}`.trim())
        .join('; ');
      ExceptionUtility.badRequest(`Invalid report params: ${errors}`);
    }

    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    const userId = userUuid ? (await this.usersService.findByUuid(userUuid)).id : null;

    const start = Date.now();
    const result = await this.dataSource.transaction(async (manager) => {
      await manager.query(`SET LOCAL statement_timeout = '15s'`);
      return definition.run(params, {
        workspaceId: workspace.id,
        workspaceUuid: workspace.uuid,
        userId,
        dataSource: manager,
      });
    });
    const durationMs = Date.now() - start;
    return {
      ...result,
      key,
      generatedAt: new Date().toISOString(),
      params,
      meta: { ...(result.meta ?? {}), durationMs },
    };
  }

  async listSaved(workspaceUuid: string, ownerUuid?: string): Promise<SavedReport[]> {
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    const ownerId = ownerUuid ? (await this.usersService.findByUuid(ownerUuid)).id : null;
    const where: Record<string, unknown> = { workspaceId: workspace.id };
    if (ownerId !== null) where.ownerId = ownerId;
    return this.savedRepo.find({ where, order: { updatedAt: 'DESC' } });
  }

  async createSaved(
    workspaceUuid: string,
    dto: CreateSavedReportDto,
    ownerUuid?: string,
  ): Promise<SavedReport> {
    if (!this.definitionsByKey.has(dto.key)) {
      ExceptionUtility.notFound('Report definition', dto.key);
    }
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    const ownerId = ownerUuid ? (await this.usersService.findByUuid(ownerUuid)).id : null;
    return this.savedRepo.save(
      this.savedRepo.create({
        workspaceId: workspace.id,
        ownerId,
        key: dto.key,
        name: dto.name,
        params: dto.params ?? {},
      }),
    );
  }

  async findSavedByUuid(uuid: string, callerWorkspaceUuid?: string): Promise<SavedReport> {
    const saved = await this.savedRepo.findOne({ where: { uuid } });
    if (!saved) ExceptionUtility.notFound('Saved report', uuid);
    if (callerWorkspaceUuid) {
      const ws = await this.workspacesService.findByUuid(callerWorkspaceUuid);
      if (saved.workspaceId !== ws.id) {
        ExceptionUtility.forbidden('Cross-workspace access denied');
      }
    }
    return saved;
  }

  async updateSaved(uuid: string, dto: UpdateSavedReportDto): Promise<SavedReport> {
    const saved = await this.findSavedByUuid(uuid);
    if (dto.name !== undefined) saved.name = dto.name;
    if (dto.params !== undefined) saved.params = dto.params;
    return this.savedRepo.save(saved);
  }

  async deleteSaved(uuid: string): Promise<void> {
    const saved = await this.findSavedByUuid(uuid);
    await this.savedRepo.remove(saved);
  }

  async runSaved(uuid: string, userUuid?: string): Promise<ReportResult> {
    const saved = await this.savedRepo.findOne({
      where: { uuid },
      relations: ['workspace'],
    });
    if (!saved) ExceptionUtility.notFound('Saved report', uuid);
    if (!saved.workspace) ExceptionUtility.notFound('Saved report workspace', uuid);
    return this.run(saved.workspace.uuid, saved.key, saved.params, userUuid);
  }
}
