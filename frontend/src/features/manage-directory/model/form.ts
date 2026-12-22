import type {
  DistributionCenter,
  DistributionCenterWrite,
} from '@/entities/distribution-center'
import type { Driver, DriverWrite } from '@/entities/driver'
import type {
  LogisticsPoint,
  LogisticsPointWrite,
} from '@/entities/logistics-point'
import type { Vehicle, VehicleWrite } from '@/entities/vehicle'

export type DirectoryKind = DirectoryEntry['kind']
export type DirectoryRecord =
  DistributionCenter | LogisticsPoint | Driver | Vehicle
export type DirectoryEntry =
  | { kind: 'drivers'; record?: Driver }
  | { kind: 'vehicles'; record?: Vehicle }
  | { kind: 'distribution-centers'; record?: DistributionCenter }
  | { kind: 'logistics-points'; record?: LogisticsPoint }
export type DirectorySubmission =
  | { kind: 'drivers'; request: DriverWrite }
  | { kind: 'vehicles'; request: VehicleWrite }
  | { kind: 'distribution-centers'; request: DistributionCenterWrite }
  | { kind: 'logistics-points'; request: LogisticsPointWrite }
