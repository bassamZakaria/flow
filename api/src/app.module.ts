import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClsModule } from 'nestjs-cls';

import { GlobalExceptionFilter } from '@/common/filters/global-exception.filter';
import { ResponseInterceptor } from '@/common/interceptors/response.interceptor';
import { clsConfig } from '@/config/cls.config';
import { buildTypeOrmOptions } from '@/config/typeorm.config';
import { DataServiceModule } from '@/data-service/data-service.module';

import { HealthModule } from '@/apps/health/health.module';

@Module({
  imports: [
    ClsModule.forRoot(clsConfig),
    TypeOrmModule.forRoot(buildTypeOrmOptions()),
    DataServiceModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
