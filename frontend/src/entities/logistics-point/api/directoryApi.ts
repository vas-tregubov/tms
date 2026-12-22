import { baseApi, type Page } from '@/shared/api'

import type { LogisticsPoint } from '../model/types'
import {
  createMockLogisticsPoint,
  readMockLogisticsPoints,
  updateMockLogisticsPoint,
} from './mockSource'
import type { LogisticsPointWrite } from './types'

const api = baseApi
  .enhanceEndpoints({ addTagTypes: ['DirectoryLogisticsPoint'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getDirectoryLogisticsPoints: build.query<
        Page<LogisticsPoint>,
        { page: number; limit: number; search?: string }
      >({
        queryFn: async (params) => {
          await Promise.resolve()
          return { data: readMockLogisticsPoints(params)! }
        },
        providesTags: ['DirectoryLogisticsPoint'],
      }),
      saveDirectoryLogisticsPoint: build.mutation<
        LogisticsPoint,
        LogisticsPointWrite
      >({
        queryFn: async (request) => {
          await Promise.resolve()
          const record =
            'changes' in request
              ? updateMockLogisticsPoint(request.id, request.changes)
              : createMockLogisticsPoint(request.input)
          return record
            ? { data: record }
            : { error: { status: 404, message: 'Запись не найдена' } }
        },
        invalidatesTags: (result) =>
          result ? ['DirectoryLogisticsPoint'] : [],
      }),
    }),
  })
export const {
  useGetDirectoryLogisticsPointsQuery,
  useSaveDirectoryLogisticsPointMutation,
} = api
