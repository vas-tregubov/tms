import { baseApi } from '@/shared/api'

import type { Route } from '../model/types'
import type { RouteListParams, RouteListResponse } from './httpTypes'
import {
  createMockRoute,
  getMockRoutePoints,
  getMockRoutes,
  updateMockRoute,
} from './mockRouteSource'
import { mockRouteTimelines } from './mockRouteTimelines'
import type {
  CreateRouteInput,
  RouteStatusRecord,
  UpdateRouteInput,
} from './types'

const waitForMockResponse = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 150))

const routeApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['Route', 'MockRoute'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getRoutes: build.query<RouteListResponse, RouteListParams>({
        providesTags: ['Route'],
        query: (params) => ({ url: '/routes', params }),
      }),
      getMockRoutes: build.query<Route[], void>({
        providesTags: ['MockRoute'],
        queryFn: async () => {
          await waitForMockResponse()
          return { data: getMockRoutes() }
        },
      }),
      getRoutePoints: build.query<Route['startPoint'][], void>({
        queryFn: async () => {
          await waitForMockResponse()
          return { data: getMockRoutePoints() }
        },
      }),
      createRoute: build.mutation<Route, CreateRouteInput>({
        queryFn: async (input) => {
          await waitForMockResponse()
          return { data: createMockRoute(input) }
        },
        invalidatesTags: ['MockRoute'],
      }),
      updateRoute: build.mutation<Route, UpdateRouteInput>({
        queryFn: async (input) => {
          await waitForMockResponse()
          if (
            getMockRoutes().find((route) => route.id === input.id)?.status ===
            'completed'
          ) {
            return {
              error: {
                status: 409,
                message: 'Завершённый маршрут нельзя редактировать',
              },
            }
          }
          const route = updateMockRoute(input)
          return route
            ? { data: route }
            : { error: { status: 404, message: 'Маршрут не найден' } }
        },
        invalidatesTags: (result) => (result ? ['MockRoute'] : []),
      }),
      getRouteById: build.query<Route, string>({
        providesTags: ['MockRoute'],
        queryFn: async (id) => {
          await waitForMockResponse()
          const route = getMockRoutes().find((item) => item.id === id)
          return route
            ? { data: route }
            : { error: { status: 404, message: 'Маршрут не найден' } }
        },
      }),
      getRouteTimeline: build.query<RouteStatusRecord[], string>({
        queryFn: async (id) => {
          await waitForMockResponse()
          if (!getMockRoutes().some((route) => route.id === id)) {
            return { error: { status: 404, message: 'Маршрут не найден' } }
          }
          // Defensive fallback for incomplete mock data, not a status-event domain rule.
          const timeline = Object.hasOwn(mockRouteTimelines, id)
            ? mockRouteTimelines[id]
            : []
          return { data: timeline }
        },
      }),
    }),
  })

export const {
  useGetRoutesQuery,
  useGetMockRoutesQuery,
  useGetRoutePointsQuery,
  useCreateRouteMutation,
  useUpdateRouteMutation,
  useGetRouteByIdQuery,
  useGetRouteTimelineQuery,
} = routeApi
