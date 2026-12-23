import type { TripStatus } from '../model/types'

export type TripStatusRecord = {
  status: TripStatus
  occurredAt: string
  author: string
  comment?: string | null
}

export type CreateTripInput = {
  date: string
  endDate: string
  startTime: string
  endTime: string
  routeIds: string[]
  driverId?: string | null
  vehicleId?: string | null
  comment?: string | null
}
