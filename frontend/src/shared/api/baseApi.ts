import {
  type BaseQueryFn,
  createApi,
  type FetchArgs,
  fetchBaseQuery,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react'

import { config } from '@/shared/config'

export type ApiError = {
  status: FetchBaseQueryError['status']
  message: string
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
  return { error: { status, message } }
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  endpoints: () => ({}),
})
