import type { Driver } from '@/entities/driver'
import type { RouteResponse } from '@/entities/route'
import type { Vehicle } from '@/entities/vehicle'

import type { Page } from '@/shared/api'
import { tripDateTime } from '@/shared/lib/date-time'

import type { Trip, TripStatus } from '../model/types'

export type TripListParams = {
  page?: number
  limit?: number
  search?: string
  dateFrom?: string
  dateTo?: string
  status?: TripStatus
}
export type TripSummaryResponse = {
  id: string
  number: string
  startsAt: string
  endsAt: string
  routeCount: number
  driver: Pick<Driver, 'id' | 'firstName' | 'lastName' | 'middleName'> | null
  vehicle: Pick<Vehicle, 'id' | 'registrationNumber'> | null
  status: TripStatus
}
export type TripResponse = Omit<
  TripSummaryResponse,
  'routeCount' | 'driver' | 'vehicle'
> & {
  driver: Driver | null
  vehicle: Vehicle | null
  routes: RouteResponse[]
  comment?: string | null
}
export type UpdateTripRequest = Partial<{
  startsAt: string
  endsAt: string
  routeIds: string[]
  driverId: string | null
  vehicleId: string | null
  comment: string | null
}>
export type TripSummary = Omit<TripSummaryResponse, 'startsAt' | 'endsAt'> & {
  date: string
  endDate: string
  startTime: string
  endTime: string
}
export type TripListResponse = Page<TripSummary>

export const tripSchedule = (trip: { startsAt: string; endsAt: string }) => {
  const start = tripDateTime(trip.startsAt),
    end = tripDateTime(trip.endsAt)
  return {
    date: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
  }
}
export const tripFromResponse = (trip: TripResponse): Trip => ({
  ...trip,
  ...tripSchedule(trip),
})
