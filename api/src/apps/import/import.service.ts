import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ClickUpJsonParser } from './parsers/clickup-json.parser';
import { ClickUpCsvParser } from './parsers/clickup-csv.parser';
import { ClickUpMapperService } from './clickup-mapper.service';
import { ImportResult } from './types/clickup-import.types';

export interface ImportContext {
  workspaceId: number;
  workspaceUuid: string;
}

@Injectable()
export class ImportService {
  private readonly jsonParser = new ClickUpJsonParser();
  private readonly csvParser = new ClickUpCsvParser();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly mapper: ClickUpMapperService,
  ) {}

  async importClickUp(file: Express.Multer.File, ctx: ImportContext): Promise<ImportResult> {
    if (!file) ExceptionUtility.badRequest('No file uploaded');
    if (!ctx?.workspaceId) ExceptionUtility.badRequest('Workspace context required');

    const name = file.originalname.toLowerCase();
    const isJson = name.endsWith('.json') || file.mimetype === 'application/json';
    const isCsv = name.endsWith('.csv') || file.mimetype === 'text/csv';

    let payload;
    if (isJson) {
      payload = this.jsonParser.parse(file.buffer);
    } else if (isCsv) {
      payload = this.csvParser.parse(file.buffer);
    } else {
      ExceptionUtility.badRequest(`Unsupported file type: ${file.mimetype || name}`);
      throw new Error('unreachable');
    }

    // Refuse identity-mint payloads. Imports may bring in projects/tasks/comments
    // for the caller's workspace, but never users or new workspaces.
    if (Array.isArray(payload.users) && payload.users.length > 0) {
      ExceptionUtility.forbidden('Importing users[] is not allowed.');
    }
    if (Array.isArray(payload.workspaces) && payload.workspaces.length > 0) {
      ExceptionUtility.forbidden('Importing workspaces[] is not allowed.');
    }
    payload.users = [];
    payload.workspaces = [];

    return this.dataSource.transaction(async (manager) => {
      return this.mapper.apply(manager, payload, ctx);
    });
  }
}
