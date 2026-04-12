import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildTypeOrmOptions } from './typeorm.config';

// CLI entrypoint for typeorm migration commands.
export default new DataSource(buildTypeOrmOptions());
