import { act, cleanup, renderHook } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import {
  useGetMockRoutesQuery,
  useGetRouteByIdQuery,
  useGetRouteTimelineQuery,
  useUpdateRouteMutation,
} from '@/entities/route'

import { baseApi } from '@/shared/api'

import { store } from './store'

// Incomplete timeline fixtures are isolated to this test file.
vi.mock('@/entities/route/api/mockRouteTimelines', () => ({
  mockRouteTimelines: {},
}))

const wrapper = ({ children }: PropsWithChildren) => (
  <Provider store={store}>{children}</Provider>
)

beforeEach(() => vi.useFakeTimers())

afterEach(async () => {
  cleanup()
  store.dispatch(baseApi.util.resetApiState())
  // Let queued store notifications finish before discarding fake timers.
  await vi.runAllTimersAsync()
  vi.clearAllTimers()
  vi.useRealTimers()
})

it('loads remaining Route demo data asynchronously through the app store', async () => {
  const { result } = renderHook(() => useGetMockRoutesQuery(), { wrapper })
  expect(result.current.isLoading).toBe(true)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })
  expect(result.current.isSuccess).toBe(true)
  expect(result.current.data!.length).toBeGreaterThan(0)
})

it('returns the demo Route requested by its opaque ID', async () => {
  const { result } = renderHook(
    () => ({
      route: useGetRouteByIdQuery('route-002'),
    }),
    { wrapper },
  )

  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })

  expect(result.current.route.isSuccess).toBe(true)
  expect(result.current.route.data?.id).toBe('route-002')
})

it('returns deterministic not-found errors instead of successful undefined data', async () => {
  const { result } = renderHook(
    () => ({
      route: useGetRouteByIdQuery('missing-route'),
      timeline: useGetRouteTimelineQuery('missing-route'),
    }),
    { wrapper },
  )

  expect(result.current.route.isLoading).toBe(true)

  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })

  expect(result.current.route.isError).toBe(true)
  expect(result.current.route.error).toEqual({
    status: 404,
    message: 'Маршрут не найден',
  })
  expect(result.current.route.data).toBeUndefined()
  expect(result.current.timeline.isError).toBe(true)
  expect(result.current.timeline.error).toEqual({
    status: 404,
    message: 'Маршрут не найден',
  })
  expect(result.current.timeline.data).toBeUndefined()
})

it('returns a successful empty timeline for an existing Route with no mock timeline entry', async () => {
  const { result } = renderHook(
    () => ({
      route: useGetRouteByIdQuery('route-002'),
      timeline: useGetRouteTimelineQuery('route-002'),
    }),
    { wrapper },
  )

  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })

  expect(result.current.route.data?.id).toBe('route-002')
  expect(result.current.timeline.isSuccess).toBe(true)
  expect(result.current.timeline.data).toEqual([])
  expect(result.current.timeline.error).toBeUndefined()
})

it('rejects direct updates to completed Routes without changing stored data', async () => {
  const { result } = renderHook(
    () => ({
      route: useGetRouteByIdQuery('route-003'),
      mutation: useUpdateRouteMutation(),
    }),
    { wrapper },
  )
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })
  const original = result.current.route.data!
  await act(async () => {
    const request = result.current.mutation[0]({
      id: original.id,
      changes: { ...original, date: '2026-12-01' },
    })
    await vi.advanceTimersByTimeAsync(200)
    expect(await request).toEqual({
      error: {
        status: 409,
        message: 'Завершённый маршрут нельзя редактировать',
      },
    })
  })
  await act(async () => {
    const request = result.current.route.refetch()
    await vi.advanceTimersByTimeAsync(200)
    await request
  })
  expect(result.current.route.data).toEqual(original)
})
