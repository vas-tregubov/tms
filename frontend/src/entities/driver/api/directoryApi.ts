import { baseApi, type ApiError, type Page, readAllPages } from '@/shared/api'

import type { Driver } from '../model/types'
import {
  createMockDriver,
  initializeMockDrivers,
  hasMockDriverWrites,
  readMockDrivers,
  updateMockDriver,
} from './mockSource'
import type { DriverWrite } from './types'

const taggedApi = baseApi.enhanceEndpoints({
  addTagTypes: ['DirectoryDriver', 'DirectoryDriverSnapshot'],
})
const snapshotApi = taggedApi.injectEndpoints({
  endpoints: (build) => ({
    getDriversSnapshot: build.query<Driver[], void>({
      queryFn: async (_params, _api, _options, query) => {
        const response = await readAllPages<Driver>(query, '/drivers')
        if (response.error) return { error: response.error }
        initializeMockDrivers(response.data!)
        return { data: response.data! }
      },
      providesTags: ['DirectoryDriverSnapshot'],
      async onQueryStarted(_params, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled
          if (hasMockDriverWrites())
            dispatch(taggedApi.util.invalidateTags(['DirectoryDriver']))
        } catch {
          /* Keep the previous snapshot and local edits on failure. */
        }
      },
    }),
  }),
})
const api = snapshotApi.injectEndpoints({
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
        return { data: readMockDrivers(params)! }
      },
      providesTags: ['DirectoryDriver'],
    }),
    saveDirectoryDriver: build.mutation<Driver, DriverWrite>({
      queryFn: async (request, _api) => {
        if (!hasMockDriverWrites()) {
          const response = await _api.dispatch(
            snapshotApi.endpoints.getDriversSnapshot.initiate(undefined, {
              subscribe: false,
              forceRefetch: true,
            }),
          )
          if (response.error) return { error: response.error as ApiError }
        }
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

export const { useGetDriversSnapshotQuery } = snapshotApi

export { snapshotApi as driverSnapshotApi }
