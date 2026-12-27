import { Module } from '@nestjs/common';

import { LogisticsPointsController } from './logistics-points.controller';
import { LogisticsPointsRepository } from './logistics-points.repository';
import { LogisticsPointsService } from './logistics-points.service';

@Module({
  controllers: [LogisticsPointsController],
  providers: [LogisticsPointsRepository, LogisticsPointsService],
})
export class LogisticsPointsModule {}
