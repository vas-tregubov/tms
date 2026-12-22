import type { Driver } from '../model/types'

export type DriverInput = Pick<
  Driver,
  'firstName' | 'lastName' | 'phone' | 'status'
> & { middleName: string | null }

export type DriverWrite =
  | { id?: never; input: DriverInput }
  | { id: string; changes: Partial<DriverInput> }
