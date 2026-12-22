import type { Vehicle } from '../model/types'

export type VehicleInput = Pick<
  Vehicle,
  'registrationNumber' | 'type' | 'maxWeightKg' | 'maxVolumeM3' | 'status'
>

export type VehicleWrite =
  | { id?: never; input: VehicleInput }
  | { id: string; changes: Partial<VehicleInput> }
