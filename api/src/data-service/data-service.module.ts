import { Global, Module } from '@nestjs/common';

/**
 * Global data-service module. Feature entities register themselves via
 * TypeOrmModule.forFeature in their own modules — this module exists as a
 * place to hang future cross-cutting repository providers (BaseRepository
 * mixin, seed helpers, etc.) and to mirror reference-backend's layout.
 */
@Global()
@Module({
  providers: [],
  exports: [],
})
export class DataServiceModule {}
