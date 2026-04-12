import { ClickUpImportPayload } from '../types/clickup-import.types';

export class ClickUpJsonParser {
  parse(buffer: Buffer): ClickUpImportPayload {
    const text = buffer.toString('utf8');
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch (err) {
      throw new Error(`Invalid JSON: ${(err as Error).message}`);
    }
    if (typeof data !== 'object' || data === null) {
      throw new Error('JSON root must be an object');
    }
    return data as ClickUpImportPayload;
  }
}
