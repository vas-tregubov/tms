import {
  type CreateTripInput,
  type Trip,
  tripFromResponse,
  type TripResponse,
} from '@/entities/trip'

import { baseApi } from '@/shared/api'
import { tripInstant } from '@/shared/lib/date-time'

const createTripApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['Trip', 'Route'] })
  .injectEndpoints({
    endpoints: (build) => ({
      createTrip: build.mutation<Trip, CreateTripInput>({
        query: (input) => ({
          url: '/trips',
          method: 'POST',
          body: {
            startsAt: tripInstant(input.date, input.startTime),
            endsAt: tripInstant(input.endDate, input.endTime),
            routeIds: input.routeIds,
            driverId: input.driverId,
            vehicleId: input.vehicleId,
            comment: input.comment ?? null,
          },
        }),
        transformResponse: (response: TripResponse) =>
          tripFromResponse(response),
        invalidatesTags: (result, error) =>
          result
            ? ['Trip', 'Route']
            : error?.code === 'ROUTE_ALREADY_ASSIGNED'
              ? ['Route']
              : [],
      }),
    }),
  })
export const { useCreateTripMutation } = createTripApi
