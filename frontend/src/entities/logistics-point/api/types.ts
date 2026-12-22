import type { LogisticsPoint } from '../model/types'

export type LogisticsPointInput = Pick<
  LogisticsPoint,
  'name' | 'city' | 'address' | 'schedule' | 'status'
>

export type LogisticsPointWrite =
  | { id?: never; input: LogisticsPointInput }
  | { id: string; changes: Partial<LogisticsPointInput> }
