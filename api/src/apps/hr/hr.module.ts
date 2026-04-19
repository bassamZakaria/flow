import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VacationRequest } from '@/data-service/entities/hr/vacation-request.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { HrController } from './hr.controller';
import { HrService } from './hr.service';
import { IntegrationsModule } from '../integrations/integrations.module';

@Module({
  imports: [TypeOrmModule.forFeature([VacationRequest, User]), IntegrationsModule],
  controllers: [HrController],
  providers: [HrService],
  exports: [HrService],
})
export class HrModule {}
