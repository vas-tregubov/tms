import { baseApi, type Page, readAllPages } from '@/shared/api'

import type { Vehicle } from '../model/types'
import {
  createMockVehicle,
  initializeMockVehicles,
  hasMockVehicleWrites,
  readMockVehicles,
  updateMockVehicle,
} from './mockSource'
import type { VehicleWrite } from './types'

const api = baseApi
  .enhanceEndpoints({ addTagTypes: ['DirectoryVehicle'] })
  .injectEndpoints({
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
          // Temporary writes need a fresh full list before local filtering and pagination.
          const response = await readAllPages<Vehicle>(query, '/vehicles')
          if (response.error) return { error: response.error }
          initializeMockVehicles(response.data!)
          return { data: readMockVehicles(params)! }
        },
        providesTags: ['DirectoryVehicle'],
      }),
      saveDirectoryVehicle: build.mutation<Vehicle, VehicleWrite>({
        queryFn: async (request, _api, _options, query) => {
          const response = await readAllPages<Vehicle>(query, '/vehicles')
          if (response.error) return { error: response.error }
          initializeMockVehicles(response.data!)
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
