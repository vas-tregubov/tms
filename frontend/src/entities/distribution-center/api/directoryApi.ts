import { baseApi, type Page } from '@/shared/api'

import type { DistributionCenter } from '../model/types'
import {
  createMockDistributionCenter,
  readMockDistributionCenters,
  updateMockDistributionCenter,
} from './mockSource'
import type { DistributionCenterWrite } from './types'

const api = baseApi
  .enhanceEndpoints({ addTagTypes: ['DirectoryDistributionCenter'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getDirectoryDistributionCenters: build.query<
        Page<DistributionCenter>,
        { page: number; limit: number; search?: string }
      >({
        queryFn: async (params) => {
          await Promise.resolve()
          return { data: readMockDistributionCenters(params)! }
        },
        providesTags: ['DirectoryDistributionCenter'],
      }),
      saveDirectoryDistributionCenter: build.mutation<
        DistributionCenter,
        DistributionCenterWrite
      >({
        queryFn: async (request) => {
          await Promise.resolve()
          const record =
            'changes' in request
              ? updateMockDistributionCenter(request.id, request.changes)
              : createMockDistributionCenter(request.input)
          return record
            ? { data: record }
            : { error: { status: 404, message: 'Запись не найдена' } }
        },
        invalidatesTags: (result) =>
          result ? ['DirectoryDistributionCenter'] : [],
      }),
    }),
  })
export const {
  useGetDirectoryDistributionCentersQuery,
  useSaveDirectoryDistributionCenterMutation,
} = api
