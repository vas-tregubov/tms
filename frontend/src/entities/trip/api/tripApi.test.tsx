import {
  httpPage,
  makeTripStore,
  tripFixtureResponse,
  tripHistory,
  tripResponse,
} from '@/test/tripFixtures'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { baseApi } from '@/shared/api'

import {
  useChangeTripStatusMutation,
  useGetTripByIdQuery,
  useGetTripReferencesQuery,
  useGetTripsQuery,
  useGetTripTimelineQuery,
  useUpdateTripMutation,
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

it('loads real details, displays UTC timestamps and keeps unknown UUIDs not found', async () => {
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

it('loads recorded status history from the Trip status-history endpoint', async () => {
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

it('changes status over HTTP and refreshes subscribed details, list and existing timeline', async () => {
  let current = {
    ...tripResponse,
    status: 'assigned' as 'assigned' | 'intransit',
  }
  let detailsReads = 0,
    listReads = 0,
    historyReads = 0
  fetch.mockImplementation(async (input) => {
    const req = input as Request
    const path = new URL(req.url).pathname
    if (path === `/api/trips/${tripResponse.id}/status`) {
      expect(req.method).toBe('PATCH')
      expect(await req.json()).toEqual({ status: 'intransit' })
      current = { ...current, status: 'intransit' }
      return Response.json(current)
    }
    if (path === `/api/trips/${tripResponse.id}`) {
      detailsReads++
      return Response.json(current)
    }
    if (path === '/api/trips') {
      listReads++
      return Response.json(httpPage([{ ...current, routeCount: 2 }]))
    }
    if (path.endsWith('/status-history')) historyReads++
    return tripFixtureResponse(req)
  })
  const { result } = renderHook(
    () => ({
      details: useGetTripByIdQuery(tripResponse.id),
      list: useGetTripsQuery({}),
      history: useGetTripTimelineQuery(tripResponse.id),
      change: useChangeTripStatusMutation(),
    }),
    { wrapper },
  )
  await waitFor(() =>
    expect(
      result.current.details.isSuccess &&
        result.current.list.isSuccess &&
        result.current.history.isSuccess,
    ).toBe(true),
  )
  await act(async () => {
    expect(
      await result.current.change[0]({
        id: tripResponse.id,
        status: 'intransit',
      }).unwrap(),
    ).toMatchObject({ status: 'intransit', date: '2026-12-10' })
  })
  await waitFor(() => {
    expect(result.current.details.data?.status).toBe('intransit')
    expect(result.current.list.data?.items[0].status).toBe('intransit')
    expect([detailsReads, listReads, historyReads]).toEqual([2, 2, 2])
  })
})

it('preserves omitted resource fields and transmits explicit null in PATCH', async () => {
  const sent: unknown[] = []
  fetch.mockImplementation(async (input) => {
    const req = input as Request
    sent.push(await req.json())
    return Response.json({
      ...tripResponse,
      driver: null,
      vehicle: null,
      status: 'created',
    })
  })
  const { result } = renderHook(() => useUpdateTripMutation(), { wrapper })
  await act(async () => {
    await result.current[0]({
      id: tripResponse.id,
      changes: { comment: null },
    }).unwrap()
  })
  await act(async () => {
    await result.current[0]({
      id: tripResponse.id,
      changes: { driverId: null },
    }).unwrap()
  })
  expect(sent).toEqual([{ comment: null }, { driverId: null }])
  expect(result.current[1].data).toMatchObject({
    driver: null,
    vehicle: null,
    status: 'created',
  })
})
