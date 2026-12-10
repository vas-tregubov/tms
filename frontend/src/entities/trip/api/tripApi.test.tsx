import {
  httpPage,
  makeTripStore,
  tripFixtureResponse,
  tripHistory,
  tripResponse,
} from '@/test/tripFixtures'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { baseApi } from '@/shared/api'

import {
  useGetTripByIdQuery,
  useGetTripReferencesQuery,
  useGetTripsQuery,
  useGetTripTimelineQuery,
} from './tripApi'

let store: ReturnType<typeof makeTripStore>
const fetch = vi.fn<typeof globalThis.fetch>()
const wrapper = ({ children }: PropsWithChildren) => (
  <Provider store={store}>{children}</Provider>
)
beforeEach(() => {
  store = makeTripStore()
  fetch
    .mockReset()
    .mockImplementation((input) => tripFixtureResponse(input as Request))
  vi.stubGlobal('fetch', fetch)
})
afterEach(() => {
  store.dispatch(baseApi.util.resetApiState())
  vi.unstubAllGlobals()
})

it('loads real details, converts multiday timestamps to Moscow and keeps unknown UUIDs not found', async () => {
  const { result } = renderHook(
    () => ({
      details: useGetTripByIdQuery(tripResponse.id),
      missing: useGetTripByIdQuery('00000000-0000-4000-8000-000000000999'),
    }),
    { wrapper },
  )
  await waitFor(() => {
    expect(result.current.details.isSuccess).toBe(true)
    expect(result.current.missing.isError).toBe(true)
  })
  expect(result.current.details.data).toMatchObject({
    date: '2026-12-10',
    endDate: '2026-12-12',
    startTime: '22:00',
    endTime: '06:00',
  })
  expect(result.current.details.data?.routes.map((route) => route.id)).toEqual(
    tripResponse.routes.map((route) => route.id),
  )
  expect(result.current.missing.error).toMatchObject({ status: 404 })
})

it('sends list query parameters to HTTP and preserves server totals', async () => {
  const { result } = renderHook(
    () =>
      useGetTripsQuery({
        page: 2,
        limit: 5,
        search: 'Иван',
        dateFrom: '2026-12-10',
        status: 'assigned',
      }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  const request = fetch.mock.calls[0][0] as Request
  expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
    page: '2',
    limit: '5',
    search: 'Иван',
    dateFrom: '2026-12-10',
    status: 'assigned',
  })
  expect(result.current.data).toMatchObject({
    total: 1,
    items: [{ routeCount: 2, endDate: '2026-12-12' }],
  })
})

it('reads all reference pages so Drivers beyond the first hundred remain selectable', async () => {
  fetch.mockImplementation(async (input) => {
    const url = new URL((input as Request).url)
    if (url.pathname === '/api/drivers') {
      const page = Number(url.searchParams.get('page'))
      return Response.json(
        httpPage(
          page === 1
            ? Array.from({ length: 100 }, (_, index) => ({
                ...tripResponse.driver,
                id: `driver-${index}`,
              }))
            : [{ ...tripResponse.driver, id: 'last-driver' }],
          101,
          page,
          100,
        ),
      )
    }
    return tripFixtureResponse(input as Request)
  })
  const { result } = renderHook(() => useGetTripReferencesQuery(), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(result.current.data?.drivers).toHaveLength(101)
  expect(result.current.data?.drivers.at(-1)?.id).toBe('last-driver')
})

it('loads recorded status history from HTTP instead of fabricating mock events', async () => {
  const { result } = renderHook(
    () => useGetTripTimelineQuery(tripResponse.id),
    { wrapper },
  )
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(result.current.data).toEqual(tripHistory)
  expect(new URL((fetch.mock.calls[0][0] as Request).url).pathname).toBe(
    `/api/trips/${tripResponse.id}/status-history`,
  )
})
