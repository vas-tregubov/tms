import {
  type BaseQueryFn,
  createApi,
  type FetchArgs,
  fetchBaseQuery,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react'

import { config } from '@/shared/config'

import type { ValidationDetail } from './httpTypes'

export type ApiError = {
  status: FetchBaseQueryError['status']
  message: string
  code?: string
  details?: ValidationDetail[]
}

const httpBaseQuery = fetchBaseQuery({ baseUrl: config.apiBaseUrl })

const baseQuery: BaseQueryFn<string | FetchArgs, unknown, ApiError> = async (
  args,
  api,
  extraOptions,
) => {
  const result = await httpBaseQuery(args, api, extraOptions)
  if (result.error === undefined) {
    return { data: result.data, meta: result.meta }
  }

  const { status } = result.error
  const data = 'data' in result.error ? result.error.data : undefined
  const message =
    typeof data === 'object' &&
    data !== null &&
    'message' in data &&
    typeof data.message === 'string'
      ? data.message
      : 'The API request failed. Please try again.'
  return {
    error: {
      status,
      message,
      ...(typeof data === 'object' &&
      data !== null &&
      'code' in data &&
      typeof data.code === 'string'
        ? { code: data.code }
        : {}),
      ...(typeof data === 'object' &&
      data !== null &&
      'details' in data &&
      Array.isArray(data.details)
        ? { details: data.details as ValidationDetail[] }
        : {}),
    },
  }
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  endpoints: () => ({}),
})
