import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ClickUpJsonParser } from './parsers/clickup-json.parser';
import { ClickUpCsvParser } from './parsers/clickup-csv.parser';
import { ClickUpMapperService } from './clickup-mapper.service';
import { ImportResult } from './types/clickup-import.types';

@Injectable()
export class ImportService {
  private readonly jsonParser = new ClickUpJsonParser();
  private readonly csvParser = new ClickUpCsvParser();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly mapper: ClickUpMapperService,
  ) {}

  async importClickUp(file: Express.Multer.File): Promise<ImportResult> {
    if (!file) ExceptionUtility.badRequest('No file uploaded');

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

    return this.dataSource.transaction(async (manager) => {
      return this.mapper.apply(manager, payload);
    });
  }
}
