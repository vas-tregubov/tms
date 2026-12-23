import type { Driver } from '@/entities/driver'
import type { RouteSummary } from '@/entities/route'
import type { Vehicle } from '@/entities/vehicle'

export type TripStatus = 'created' | 'assigned' | 'intransit' | 'completed'

export type Trip = {
  id: string
  number: string
  date: string
  routes: RouteSummary[]
  endDate: string
  driver: Driver | null
  vehicle: Vehicle | null
  startTime: string
  endTime: string
  status: TripStatus
  comment?: string | null
}
