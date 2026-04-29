import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { getEnv } from './environments';

function parseAllowedOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((origin) => {
      if (origin === '*') return false;
      try {
        const url = new URL(origin);
        return url.protocol === 'http:' || url.protocol === 'https:';
      } catch {
        return false;
      }
    });
}

async function bootstrap() {
  const env = getEnv();
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule, {
    logger: env.NODE_ENV === 'production' ? ['log', 'warn', 'error'] : ['log', 'warn', 'error', 'debug', 'verbose'],
    rawBody: true,
  });

  app.setGlobalPrefix(env.API_PREFIX.replace(/^\//, ''));

  app.use(
    helmet({
      contentSecurityPolicy: env.SWAGGER_ENABLED ? false : undefined,
      crossOriginEmbedderPolicy: false,
    }),
  );

  const allowedOrigins = parseAllowedOrigins(env.CORS_ORIGIN);
  if (env.NODE_ENV === 'production' && allowedOrigins.length === 0) {
    throw new Error('CORS_ORIGIN must list at least one http(s):// origin in production');
  }
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  if (env.SWAGGER_ENABLED) {
    const config = new DocumentBuilder()
      .setTitle('Flow API')
      .setDescription('Internal project management tool')
      .setVersion('0.1.0')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  // Optional auto-seed on dev startup
  if (env.SEED_ON_STARTUP && env.NODE_ENV !== 'production') {
    try {
      const { SeederService } = await import('./database/seeder/seeder.service');
      const seeder = app.get(SeederService);
      const { created } = await seeder.run();
      if (created) logger.log('Dev seed applied');
    } catch (err) {
      logger.warn(`Seed skipped: ${(err as Error).message}`);
    }
  }

  await app.listen(env.PORT);
  logger.log(`Flow API listening on http://localhost:${env.PORT}${env.API_PREFIX}`);
  if (env.SWAGGER_ENABLED) {
    logger.log(`Swagger docs at http://localhost:${env.PORT}/api/docs`);
  }
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Fatal bootstrap error:', err);
  process.exit(1);
});
