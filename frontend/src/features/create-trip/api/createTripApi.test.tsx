import {
  makeTripStore,
  tripFixtureResponse,
  tripResponse,
  tripRoutes,
} from '@/test/tripFixtures'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useGetRoutesQuery } from '@/entities/route'
import {
  type CreateTripInput,
  useGetTripsQuery,
  useUpdateTripMutation,
} from '@/entities/trip'

import { baseApi } from '@/shared/api'

import { useCreateTripMutation } from './createTripApi'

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
const input: CreateTripInput = {
  date: '2026-12-10',
  endDate: '2026-12-12',
  startTime: '22:00',
  endTime: '06:00',
  driverId: tripResponse.driver.id,
  vehicleId: tripResponse.vehicle.id,
  routeIds: [...tripRoutes].reverse().map((route) => route.id),
  comment: 'Условия',
}

it('sends one atomic POST with instants and ordered real IDs, then refreshes server lists', async () => {
  const { result } = renderHook(
    () => ({
      create: useCreateTripMutation(),
      trips: useGetTripsQuery({}),
      routes: useGetRoutesQuery({}),
    }),
    { wrapper },
  )
  await waitFor(() =>
    expect(
      result.current.trips.isSuccess && result.current.routes.isSuccess,
    ).toBe(true),
  )
  await act(async () => {
    const trip = await result.current.create[0](input).unwrap()
    expect(trip).toMatchObject({
      id: tripResponse.id,
      endDate: '2026-12-12',
      startTime: '22:00',
    })
  })
  const post = fetch.mock.calls
    .map(([request]) => request as Request)
    .find((request) => request.method === 'POST')!
  expect(await post.clone().json()).toEqual({
    startsAt: '2026-12-10T22:00:00.000Z',
    endsAt: '2026-12-12T06:00:00.000Z',
    routeIds: input.routeIds,
    driverId: input.driverId,
    vehicleId: input.vehicleId,
    comment: 'Условия',
  })
  await waitFor(() =>
    expect(
      fetch.mock.calls.filter(
        ([request]) => (request as Request).method === 'GET',
      ),
    ).toHaveLength(4),
  )
})

it('retains the backend conflict code without fabricating a saved Trip', async () => {
  fetch.mockImplementation(async () =>
    Response.json(
      { code: 'ROUTE_ALREADY_ASSIGNED', message: 'Route is assigned.' },
      { status: 409 },
    ),
  )
  const { result } = renderHook(() => useCreateTripMutation(), { wrapper })
  await act(async () => {
    await expect(result.current[0](input).unwrap()).rejects.toMatchObject({
      status: 409,
      code: 'ROUTE_ALREADY_ASSIGNED',
    })
  })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('refreshes Routes after a persisted Trip composition edit', async () => {
  let reads = 0
  fetch.mockImplementation(async (input) => {
    const req = input as Request
    if (new URL(req.url).pathname === '/api/routes') reads++
    return tripFixtureResponse(req)
  })
  const { result } = renderHook(
    () => ({ routes: useGetRoutesQuery({}), edit: useUpdateTripMutation() }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.routes.isSuccess).toBe(true))
  await act(async () => {
    await result.current.edit[0]({
      id: tripResponse.id,
      changes: { routeIds: [tripRoutes[0].id] },
    }).unwrap()
  })
  await waitFor(() => expect(reads).toBe(2))
})
