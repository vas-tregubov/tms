import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { createDatabaseOptions } from './infrastructure/database/database.config';
import { ApiExceptionFilter } from './infrastructure/http/api-exception.filter';
import { createRequestValidationPipe } from './infrastructure/http/request-validation.pipe';
import { RoutesModule } from './modules/routes/routes.module';

@Module({
  imports: [
    RoutesModule,
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...createDatabaseOptions(), retryAttempts: 1 }),
    }),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_PIPE, useFactory: createRequestValidationPipe },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
