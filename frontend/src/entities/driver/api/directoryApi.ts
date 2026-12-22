import { baseApi, type Page, readAllPages } from '@/shared/api'

import type { Driver } from '../model/types'
import {
  createMockDriver,
  initializeMockDrivers,
  hasMockDriverWrites,
  readMockDrivers,
  updateMockDriver,
} from './mockSource'
import type { DriverWrite } from './types'

const api = baseApi
  .enhanceEndpoints({ addTagTypes: ['DirectoryDriver'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getDirectoryDrivers: build.query<
        Page<Driver>,
        { page: number; limit: number; search?: string }
      >({
        queryFn: async (params, _api, _options, query) => {
          if (!hasMockDriverWrites()) {
            const response = await query({ url: '/drivers', params })
            if (response.error) return { error: response.error }
            return { data: response.data as Page<Driver> }
          }
          // Temporary writes need a fresh full list before local filtering and pagination.
          const response = await readAllPages<Driver>(query, '/drivers')
          if (response.error) return { error: response.error }
          initializeMockDrivers(response.data!)
          return { data: readMockDrivers(params)! }
        },
        providesTags: ['DirectoryDriver'],
      }),
      saveDirectoryDriver: build.mutation<Driver, DriverWrite>({
        queryFn: async (request, _api, _options, query) => {
          const response = await readAllPages<Driver>(query, '/drivers')
          if (response.error) return { error: response.error }
          initializeMockDrivers(response.data!)
          const record =
            'changes' in request
              ? updateMockDriver(request.id, request.changes)
              : createMockDriver(request.input)
          return record
            ? { data: record }
            : { error: { status: 404, message: 'Запись не найдена' } }
        },
        invalidatesTags: (result) => (result ? ['DirectoryDriver'] : []),
      }),
    }),
  })
export const { useGetDirectoryDriversQuery, useSaveDirectoryDriverMutation } =
  api
