import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ResourceAllowlistDomain } from '@/data-service/entities/workspace/resource-allowlist-domain.entity';
import { AllowlistsService } from './allowlists.service';
import { AllowlistsController } from './allowlists.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ResourceAllowlistDomain])],
  providers: [AllowlistsService],
  controllers: [AllowlistsController],
  exports: [AllowlistsService],
})
export class AllowlistsModule {}
