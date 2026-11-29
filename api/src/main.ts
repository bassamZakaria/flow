import 'reflect-metadata';
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { getEnv, NodeEnv } from './environments';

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

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: env.NODE_ENV === 'production' ? ['log', 'warn', 'error'] : ['log', 'warn', 'error', 'debug', 'verbose'],
    rawBody: true,
  });

  app.setGlobalPrefix(env.API_PREFIX.replace(/^\//, ''));

  // Trust the immediate proxy hop (e.g. a load balancer or CDN). Without this,
  // req.ip returns the proxy address and X-Forwarded-For becomes attacker-
  // controllable for audit logging and rate limiting.
  app.set('trust proxy', 1);

  // Cap request bodies. Multer governs multipart; this guards JSON/urlencoded.
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ limit: '1mb', extended: true }));

  // CSP is disabled only outside production (Swagger UI needs inline scripts).
  // Bootstrap (env validation) forbids SWAGGER_ENABLED in production.
  const allowSwaggerCspBypass = env.NODE_ENV !== NodeEnv.Production && env.SWAGGER_ENABLED;
  app.use(
    helmet({
      contentSecurityPolicy: allowSwaggerCspBypass ? false : undefined,
      crossOriginEmbedderPolicy: false,
      strictTransportSecurity: env.NODE_ENV === NodeEnv.Production
        ? { maxAge: 15552000, includeSubDomains: true, preload: false }
        : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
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

  // Optional auto-seed on startup (gated by SEED_ON_STARTUP)
  if (env.SEED_ON_STARTUP) {
    try {
      const { SeederService } = await import('./database/seeder/seeder.service');
      const seeder = app.get(SeederService);
      const { created } = await seeder.run();
      if (created) logger.log('Seed applied');
    } catch (err) {
      logger.warn(`Seed skipped: ${(err as Error).message}`);
    }
  }

  app.enableShutdownHooks();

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
