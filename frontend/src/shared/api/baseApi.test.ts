import { configureStore } from '@reduxjs/toolkit'
import { afterEach, expect, it, vi } from 'vitest'

import { baseApi } from './baseApi'

const api = baseApi.injectEndpoints({
  endpoints: (build) => ({
    transportProbe: build.query<{ value: number }, void>({
      query: () => '/probe',
    }),
    mockTransportProbe: build.query<null, void>({
      queryFn: () => ({ error: { status: 409, message: 'Mock conflict' } }),
    }),
  }),
})

const makeStore = () =>
  configureStore({
    reducer: { [api.reducerPath]: api.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(api.middleware),
  })

afterEach(() => vi.unstubAllGlobals())

it('uses the configured API URL for an HTTP endpoint', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ value: 42 }))
  vi.stubGlobal('fetch', fetch)
  const store = makeStore()
  try {
    expect(
      await store.dispatch(api.endpoints.transportProbe.initiate()).unwrap(),
    ).toEqual({ value: 42 })
    const request = fetch.mock.calls[0][0] as Request
    expect(request.url).toBe('http://api.example.test/api/probe')
  } finally {
    store.dispatch(api.util.resetApiState())
  }
})

it('maps an API error to the existing status/message contract', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: 'VALIDATION_ERROR', message: 'Invalid fields.' },
          { status: 400 },
        ),
      ),
  )
  const store = makeStore()
  try {
    await expect(
      store.dispatch(api.endpoints.transportProbe.initiate()).unwrap(),
    ).rejects.toEqual({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Invalid fields.',
    })
  } finally {
    store.dispatch(api.util.resetApiState())
  }
})

it('reports network failures without exposing the raw exception', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Private detail')))
  const store = makeStore()
  try {
    await expect(
      store.dispatch(api.endpoints.transportProbe.initiate()).unwrap(),
    ).rejects.toEqual({
      status: 'FETCH_ERROR',
      message: 'The API request failed. Please try again.',
    })
  } finally {
    store.dispatch(api.util.resetApiState())
  }
})

it('preserves mock queryFn errors without making HTTP requests', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const store = makeStore()
  try {
    await expect(
      store.dispatch(api.endpoints.mockTransportProbe.initiate()).unwrap(),
    ).rejects.toEqual({ status: 409, message: 'Mock conflict' })
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    store.dispatch(api.util.resetApiState())
  }
})
