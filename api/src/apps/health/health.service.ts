import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { getEnv } from '@/environments';

@Injectable()
export class HealthService {
  private readonly startedAt = Date.now();
  private readonly version = getEnv().APP_VERSION;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async check() {
    let db: 'ok' | 'down' = 'down';
    try {
      await this.dataSource.query('SELECT 1');
      db = 'ok';
    } catch {
      db = 'down';
    }

    return {
      status: db === 'ok' ? 'ok' : 'degraded',
      db,
      uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000),
      version: this.version,
      timestamp: new Date().toISOString(),
    };
  }
}
