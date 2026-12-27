import { Module } from '@nestjs/common';

import { DistributionCentersController } from './distribution-centers.controller';
import { DistributionCentersRepository } from './distribution-centers.repository';
import { DistributionCentersService } from './distribution-centers.service';

@Module({
  controllers: [DistributionCentersController],
  providers: [DistributionCentersRepository, DistributionCentersService],
})
export class DistributionCentersModule {}
