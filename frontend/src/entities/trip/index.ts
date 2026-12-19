export type { Trip, TripStatus } from './model/types'
export {
  useGetTripsQuery,
  useGetTripReferencesQuery,
  useGetTripByIdQuery,
  useUpdateTripMutation,
} from './api/tripApi'

export { TRIP_STATUS_OPTIONS, getTripStatusOption } from './lib/statusOptions'


export type { CreateTripInput } from './api/types'

export type {
  TripListParams,
  TripListResponse,
  TripSummary,
  TripResponse,
  UpdateTripRequest,
} from './api/httpTypes'
export { tripFromResponse } from './api/httpTypes'
