import { configureStore } from '@reduxjs/toolkit'
import { afterAll, beforeAll } from 'vitest'

import type { RouteResponse } from '@/entities/route'
import type { TripResponse } from '@/entities/trip'

import { baseApi } from '@/shared/api'

export const tripRoutes: RouteResponse[] = [1, 2].map((number) => ({
  id: `00000000-0000-4000-8000-00000000000${number}`,
  number: `MR-90000${number}`,
  date: '2026-12-10',
  status: 'created',
  startPoint: {
    id: '00000000-0000-4000-8000-000000000010',
    type: 'distribution-center',
    name: 'РЦ Северный',
  },
  endPoint: {
    id: '00000000-0000-4000-8000-000000000011',
    type: 'logistics-point',
    name: 'Центральный',
  },
  startTime: '09:00',
  endTime: '10:00',
  comment: 'Route note',
}))
export const tripResponse = {
  id: '00000000-0000-4000-8000-000000000100',
  number: 'TR-900001',
  startsAt: '2026-12-10T22:00:00Z',
  endsAt: '2026-12-12T06:00:00Z',
  status: 'assigned',
  driver: {
    status: 'available',
    code: 'В-0001',
    id: '00000000-0000-4000-8000-000000000200',
    firstName: 'Иван',
    lastName: 'Петров',
    middleName: null,
    phone: '+70000000001',
  },
  vehicle: {
    code: 'ТС-0001',
    id: '00000000-0000-4000-8000-000000000300',
    registrationNumber: 'TEST-1',
    type: 'Van',
    maxWeightKg: 1000,
    maxVolumeM3: 12.5,
    status: 'available',
  },
  routes: [...tripRoutes]
    .reverse()
    .map((route) => ({ ...route, status: 'assigned' })),
  comment: 'Условия',
} satisfies TripResponse
export const httpPage = <T>(
  items: T[],
  total = items.length,
  page = 1,
  limit = 5,
) => ({ items, total, page, limit })
export const tripHistory = [
  {
    status: 'assigned',
    occurredAt: '2026-12-01T10:00:00Z',
    author: 'System',
  },
]
export const tripFixtureResponse = async (input: Request) => {
  const { pathname, searchParams } = new URL(input.url)
  const page = Number(searchParams.get('page') ?? 1),
    limit = Number(searchParams.get('limit') ?? 5)
  if (pathname === '/api/drivers')
    return Response.json(httpPage([tripResponse.driver], 1, page, limit))
  if (pathname === '/api/vehicles')
    return Response.json(httpPage([tripResponse.vehicle], 1, page, limit))
  if (pathname === '/api/routes')
    return Response.json(httpPage(tripRoutes, 2, page, limit))
  if (pathname.endsWith('/status-history')) {
    const items = pathname.startsWith('/api/trips/')
      ? tripHistory
      : [
          {
            status: 'assigned',
            occurredAt: '2026-12-01T10:00:00Z',
            author: 'System',
          },
        ]
    return Response.json(httpPage(items, items.length, page, limit))
  }
  const route = tripRoutes.find(
    (route) => pathname === `/api/routes/${route.id}`,
  )
  if (route) return Response.json(route)
  if (pathname === '/api/trips' && input.method === 'POST')
    return Response.json(tripResponse, { status: 201 })
  if (pathname === '/api/trips')
    return Response.json(
      httpPage([{ ...tripResponse, routeCount: 2 }], 1, page, limit),
    )
  if (pathname === `/api/trips/${tripResponse.id}`) {
    if (input.method === 'PATCH')
      return Response.json({
        ...tripResponse,
        ...((await input.json()) as { comment: string | null }),
      })
    return Response.json(tripResponse)
  }
  return Response.json(
    { code: 'RESOURCE_NOT_FOUND', message: 'Not found' },
    { status: 404 },
  )
}
export const makeTripStore = () =>
  configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (middleware) => middleware().concat(baseApi.middleware),
  })

export const installDialogTestMethods = () => {
  const names = ['showModal', 'close'] as const
  const descriptors = names.map((name) =>
    Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name),
  )
  beforeAll(() =>
    names.forEach((name) =>
      Object.defineProperty(HTMLDialogElement.prototype, name, {
        configurable: true,
        value: function (this: HTMLDialogElement) {
          this.open = name === 'showModal'
        },
      }),
    ),
  )
  afterAll(() =>
    names.forEach((name, index) => {
      const descriptor = descriptors[index]
      if (descriptor)
        Object.defineProperty(HTMLDialogElement.prototype, name, descriptor)
      else Reflect.deleteProperty(HTMLDialogElement.prototype, name)
    }),
  )
}
