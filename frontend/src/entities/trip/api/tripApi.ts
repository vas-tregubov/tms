import type { Driver } from '@/entities/driver'
import type { Vehicle } from '@/entities/vehicle'

import { baseApi, type Page, readAllPages } from '@/shared/api'

import type { Trip, TripStatus } from '../model/types'
import {
  tripFromResponse,
  type TripListParams,
  type TripListResponse,
  tripSchedule,
  type TripSummaryResponse,
  type UpdateTripRequest,
} from './httpTypes'
import type { TripStatusRecord } from './types'

const tripApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['Trip', 'Route'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getTripReferences: build.query<
        { drivers: Driver[]; vehicles: Vehicle[] },
        void
      >({
        queryFn: async (_, _api, _options, query) => {
          const [drivers, vehicles] = await Promise.all([
            readAllPages<Driver>(query, '/drivers'),
            readAllPages<Vehicle>(query, '/vehicles'),
          ])
          if (drivers.error) return { error: drivers.error }
          if (vehicles.error) return { error: vehicles.error }
          return { data: { drivers: drivers.data!, vehicles: vehicles.data! } }
        },
      }),
      getTrips: build.query<TripListResponse, TripListParams>({
        query: (params) => ({ url: '/trips', params }),
        transformResponse: (response: Page<TripSummaryResponse>) => ({
          ...response,
          items: response.items.map(({ startsAt, endsAt, ...trip }) => ({
            ...trip,
            ...tripSchedule({ startsAt, endsAt }),
          })),
        }),
        providesTags: ['Trip'],
      }),
      getTripById: build.query<Trip, string>({
        query: (id) => `/trips/${encodeURIComponent(id)}`,
        transformResponse: tripFromResponse,
        providesTags: (_result, _error, id) => [{ type: 'Trip', id }],
      }),
      getTripTimeline: build.query<TripStatusRecord[], string>({
        queryFn: (id, _api, _options, query) =>
          readAllPages<TripStatusRecord>(
            query,
            `/trips/${encodeURIComponent(id)}/status-history`,
          ),
        providesTags: ['Trip'],
      }),
      changeTripStatus: build.mutation<
        Trip,
        { id: string; status: TripStatus }
      >({
        query: ({ id, status }) => ({
          url: `/trips/${encodeURIComponent(id)}/status`,
          method: 'PATCH',
          body: { status },
        }),
        transformResponse: tripFromResponse,
        invalidatesTags: (result, error) =>
          result || error?.status === 409 ? ['Trip'] : [],
      }),
      updateTrip: build.mutation<
        Trip,
        { id: string; changes: UpdateTripRequest }
      >({
        query: ({ id, changes }) => ({
          url: `/trips/${encodeURIComponent(id)}`,
          method: 'PATCH',
          body: changes,
        }),
        transformResponse: tripFromResponse,
        invalidatesTags: (result, error) =>
          result || error?.status === 409 ? ['Trip', 'Route'] : [],
      }),
    }),
  })

export const {
  useChangeTripStatusMutation,
  useGetTripByIdQuery,
  useGetTripReferencesQuery,
  useGetTripsQuery,
  useGetTripTimelineQuery,
  useUpdateTripMutation,
} = tripApi
