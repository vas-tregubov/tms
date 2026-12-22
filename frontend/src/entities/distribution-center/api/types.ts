import type { DistributionCenter } from '../model/types'

export type DistributionCenterInput = Pick<
  DistributionCenter,
  'name' | 'city' | 'address' | 'status'
>

export type DistributionCenterWrite =
  | { id?: never; input: DistributionCenterInput }
  | { id: string; changes: Partial<DistributionCenterInput> }
