import { baseApi, type ApiError, type Page, readAllPages } from '@/shared/api'

import type { Vehicle } from '../model/types'
import {
  createMockVehicle,
  initializeMockVehicles,
  hasMockVehicleWrites,
  readMockVehicles,
  updateMockVehicle,
} from './mockSource'
import type { VehicleWrite } from './types'

const taggedApi = baseApi.enhanceEndpoints({
  addTagTypes: ['DirectoryVehicle', 'DirectoryVehicleSnapshot'],
})
const snapshotApi = taggedApi.injectEndpoints({
  endpoints: (build) => ({
    getVehiclesSnapshot: build.query<Vehicle[], void>({
      queryFn: async (_params, _api, _options, query) => {
        const response = await readAllPages<Vehicle>(query, '/vehicles')
        if (response.error) return { error: response.error }
        initializeMockVehicles(response.data!)
        return { data: response.data! }
      },
      providesTags: ['DirectoryVehicleSnapshot'],
      async onQueryStarted(_params, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled
          if (hasMockVehicleWrites())
            dispatch(taggedApi.util.invalidateTags(['DirectoryVehicle']))
        } catch {
          /* Keep the previous snapshot and local edits on failure. */
        }
      },
    }),
  }),
})
const api = snapshotApi.injectEndpoints({
  endpoints: (build) => ({
    getDirectoryVehicles: build.query<
      Page<Vehicle>,
      { page: number; limit: number; search?: string }
    >({
      queryFn: async (params, _api, _options, query) => {
        if (!hasMockVehicleWrites()) {
          const response = await query({ url: '/vehicles', params })
          if (response.error) return { error: response.error }
          return { data: response.data as Page<Vehicle> }
        }
        return { data: readMockVehicles(params)! }
      },
      providesTags: ['DirectoryVehicle'],
    }),
    saveDirectoryVehicle: build.mutation<Vehicle, VehicleWrite>({
      queryFn: async (request, _api) => {
        if (!hasMockVehicleWrites()) {
          const response = await _api.dispatch(
            snapshotApi.endpoints.getVehiclesSnapshot.initiate(undefined, {
              subscribe: false,
              forceRefetch: true,
            }),
          )
          if (response.error) return { error: response.error as ApiError }
        }
        const record =
          'changes' in request
            ? updateMockVehicle(request.id, request.changes)
            : createMockVehicle(request.input)
        return record
          ? { data: record }
          : { error: { status: 404, message: 'Запись не найдена' } }
      },
      invalidatesTags: (result) => (result ? ['DirectoryVehicle'] : []),
    }),
  }),
})
export const { useGetDirectoryVehiclesQuery, useSaveDirectoryVehicleMutation } =
  api

export const { useGetVehiclesSnapshotQuery } = snapshotApi

export { snapshotApi as vehicleSnapshotApi }
