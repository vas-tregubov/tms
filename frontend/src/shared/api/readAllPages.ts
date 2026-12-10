import type { FetchArgs } from '@reduxjs/toolkit/query'

import type { ApiError } from './baseApi'

export type Page<T> = { items: T[]; total: number; page: number; limit: number }
type Query = (
  args: FetchArgs,
) =>
  | { data?: unknown; error?: ApiError }
  | PromiseLike<{ data?: unknown; error?: ApiError }>

// Used by existing unpaginated selects/history; list screens request one page.
export const readAllPages = async <T>(query: Query, url: string) => {
  const items: T[] = []
  for (let page = 1; ; page += 1) {
    const result = await query({ url, params: { page, limit: 100 } })
    if (result.error) return { error: result.error }
    const data = result.data as Page<T>
    items.push(...data.items)
    if (!data.items.length || page * data.limit >= data.total)
      return { data: items }
  }
}
