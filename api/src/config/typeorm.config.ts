import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { DataSourceOptions } from 'typeorm';
import { getEnv } from '@/environments';
import { SnakeNamingStrategy } from './typeorm-naming-strategy';

function buildSslOptions(env: ReturnType<typeof getEnv>): false | { rejectUnauthorized: boolean } {
  if (!env.DATABASE_SSL) return false;
  return { rejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED };
}

export function buildTypeOrmOptions(): TypeOrmModuleOptions & DataSourceOptions {
  const env = getEnv();

  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    synchronize: env.DATABASE_SYNC,
    logging: env.DATABASE_LOGGING,
    maxQueryExecutionTime: 10_000,
    namingStrategy: new SnakeNamingStrategy(),
    entities: [__dirname + '/../data-service/entities/**/*.entity.{ts,js}'],
    migrations: [__dirname + '/../database/migrations/*.{ts,js}'],
    migrationsRun: false,
    autoLoadEntities: true,
    ssl: buildSslOptions(env),
  } as TypeOrmModuleOptions & DataSourceOptions;
}
