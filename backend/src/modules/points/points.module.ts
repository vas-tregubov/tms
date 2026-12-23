import { Module } from '@nestjs/common';

import { PointsController } from './points.controller';
import { PointsRepository } from './points.repository';
import { PointsService } from './points.service';

@Module({
  controllers: [PointsController],
  providers: [PointsRepository, PointsService],
})
export class PointsModule {}
