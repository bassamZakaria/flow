import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from '@/app.module';
import { SeederService } from './seeder.service';

async function main() {
  const logger = new Logger('Seed');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'warn', 'error'],
  });
  try {
    const seeder = app.get(SeederService);
    const result = await seeder.run();
    logger.log(result.created ? 'Seed applied' : 'Seed already present — no changes');
  } catch (err) {
    logger.error('Seed failed', err instanceof Error ? err.stack : String(err));
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main();
