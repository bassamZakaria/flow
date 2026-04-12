import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { DataSourceOptions } from 'typeorm';
import { DatabaseType, getEnv } from '@/environments';
import { SnakeNamingStrategy } from './typeorm-naming-strategy';

export function buildTypeOrmOptions(): TypeOrmModuleOptions & DataSourceOptions {
  const env = getEnv();

  const common = {
    synchronize: env.DATABASE_SYNC,
    logging: env.DATABASE_LOGGING,
    namingStrategy: new SnakeNamingStrategy(),
    entities: [__dirname + '/../data-service/entities/**/*.entity.{ts,js}'],
    migrations: [__dirname + '/../database/migrations/*.{ts,js}'],
    migrationsRun: false,
    autoLoadEntities: true,
  };

  if (env.DATABASE_TYPE === DatabaseType.Sqlite) {
    return {
      type: 'sqlite',
      database: env.DATABASE_URL,
      ...common,
    } as TypeOrmModuleOptions & DataSourceOptions;
  }

  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    ...common,
  } as TypeOrmModuleOptions & DataSourceOptions;
}
