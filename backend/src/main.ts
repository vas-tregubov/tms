import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:4173',
      'http://127.0.0.1:4173',
    ],
  });
  app.enableShutdownHooks();
  await app.listen(
    process.env.PORT ?? 3000,
    process.env.HOST?.trim() || '127.0.0.1',
  );
}
bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
