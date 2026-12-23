export type { Trip, TripStatus } from './model/types'
export {
  useChangeTripStatusMutation,
  useGetTripByIdQuery,
  useGetTripReferencesQuery,
  useGetTripsQuery,
  useGetTripTimelineQuery,
  useUpdateTripMutation,
} from './api/tripApi'

export { TRIP_STATUS_OPTIONS, getTripStatusOption } from './lib/statusOptions'

export type { CreateTripInput } from './api/types'
export type { TripStatusRecord } from './api/types'
export { getTripTimelineProgress } from './lib/getTripTimelineProgress'

export type {
  TripListParams,
  TripListResponse,
  TripResponse,
  TripSummary,
  UpdateTripRequest,
} from './api/httpTypes'
export { tripFromResponse } from './api/httpTypes'
