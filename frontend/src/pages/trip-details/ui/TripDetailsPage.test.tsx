import {
  installDialogTestMethods,
  httpPage,
  makeTripStore,
  tripFixtureResponse,
  tripResponse,
  tripRoutes,
} from '@/test/tripFixtures'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import AppRouter from '@/app/router'

import type { TripResponse } from '@/entities/trip'

import { baseApi } from '@/shared/api'

installDialogTestMethods()
let store: ReturnType<typeof makeTripStore>
const fetch = vi.fn<typeof globalThis.fetch>()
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
const renderPage = (id = tripResponse.id) =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[`/trips/${id}`]}>
        <AppRouter />
      </MemoryRouter>
    </Provider>,
  )

it('shows persisted Trip facts and UTC dates and follows real Route UUIDs', async () => {
  renderPage()
  await screen.findByRole('heading', { name: `Рейс ${tripResponse.number}` })
  const information = screen.getByRole('region', { name: 'Общая информация' })
  for (const [label, value] of [
    ['Дата начала', '10.12.2026'],
    ['Дата окончания', '12.12.2026'],
    ['Время начала', '22:00'],
    ['Время окончания', '06:00'],
  ]) {
    const term = within(information).getByText(label, { exact: true })
    expect(term.tagName).toBe('DT')
    expect(term.nextElementSibling?.textContent).toBe(value)
  }
  expect(within(information).queryByText(/UTC/)).toBeNull()
  expect(screen.getByText('12.12.2026', { exact: true })).toBeTruthy()
  expect(await screen.findAllByText('01.12.2026 10:00')).toHaveLength(2)
  const table = screen.getByRole('table', { name: 'Маршруты в рейсе' })
  expect(
    within(table)
      .getAllByRole('link')
      .map((link) => link.textContent),
  ).toEqual(tripResponse.routes.map((route) => route.number))
  fireEvent.click(
    within(table).getByRole('link', { name: tripRoutes[0].number }),
  )
  await screen.findByRole('heading', {
    name: `Маршрут ${tripRoutes[0].number}`,
  })
  expect(
    fetch.mock.calls.some(
      ([request]) =>
        new URL((request as Request).url).pathname ===
        `/api/routes/${tripRoutes[0].id}`,
    ),
  ).toBe(true)
})

it('PATCHes editable Trip fields and retains the draft on network failure for retry', async () => {
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Редактировать' }))
  const dialog = screen.getByRole('dialog', {
    name: 'Редактирование рейса',
  })
  fireEvent.change(
    within(dialog).getByLabelText('Комментарий / особые условия'),
    { target: { value: 'New comment' } },
  )
  fetch.mockImplementation(async (input) => {
    if ((input as Request).method === 'PATCH') throw new Error('offline')
    return tripFixtureResponse(input as Request)
  })
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Сохранить изменения' }),
  )
  await within(dialog).findByRole('alert')
  expect(
    (within(dialog).getByRole('textbox') as HTMLTextAreaElement).value,
  ).toBe('New comment')
  fetch.mockImplementation((input) => tripFixtureResponse(input as Request))
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Сохранить изменения' }),
  )
  await waitFor(() => expect(dialog.hasAttribute('open')).toBe(false))
  const patch = fetch.mock.calls
    .map(([request]) => request as Request)
    .find((request) => request.method === 'PATCH')!
  expect(await patch.clone().json()).toMatchObject({
    startsAt: '2026-12-10T22:00:00.000Z',
    endsAt: '2026-12-12T06:00:00.000Z',
    routeIds: tripResponse.routes.map(({ id }) => id),
    comment: 'New comment',
  })
  expect(await patch.clone().json()).not.toHaveProperty('driverId')
  expect(await patch.clone().json()).not.toHaveProperty('vehicleId')
})

it('offers available Routes from pages beyond the first hundred', async () => {
  fetch.mockImplementation(async (input) => {
    const url = new URL((input as Request).url)
    if (
      url.pathname === '/api/routes' &&
      url.searchParams.get('status') === 'created'
    ) {
      const page = Number(url.searchParams.get('page'))
      const items =
        page === 1
          ? Array.from({ length: 100 }, (_, index) => ({
              ...tripRoutes[0],
              id: `route-page-one-${index}`,
              status: 'created' as const,
            }))
          : [
              {
                ...tripRoutes[0],
                id: 'route-beyond-first-page',
                number: 'MR-BEYOND-FIRST-PAGE',
                status: 'created' as const,
              },
            ]
      return Response.json(httpPage(items, 101, page, 100))
    }
    return tripFixtureResponse(input as Request)
  })
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Редактировать' }))
  const selector = await screen.findByRole('combobox', {
    name: 'Добавить маршрут',
  })
  await within(selector).findByRole('option', {
    name: /MR-BEYOND-FIRST-PAGE/,
  })
})

it('shows an error and retries loading available Routes', async () => {
  let routeRequests = 0
  fetch.mockImplementation(async (input) => {
    const url = new URL((input as Request).url)
    if (
      url.pathname === '/api/routes' &&
      url.searchParams.get('status') === 'created'
    ) {
      routeRequests += 1
      if (routeRequests === 1)
        return Response.json(
          { code: 'INTERNAL_ERROR', message: 'Unavailable' },
          { status: 500 },
        )
      return Response.json(
        httpPage(
          [
            {
              ...tripRoutes[0],
              id: '00000000-0000-4000-8000-000000000099',
              number: 'MR-900099',
            },
          ],
          1,
          1,
          100,
        ),
      )
    }
    return tripFixtureResponse(input as Request)
  })
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Редактировать' }))
  const dialog = screen.getByRole('dialog', {
    name: 'Редактирование рейса',
  })
  expect((await within(dialog).findByRole('alert')).textContent).toContain(
    'Не удалось загрузить доступные маршруты',
  )
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Повторить попытку' }),
  )
  await within(dialog).findByRole('option', {
    name: /MR-900099/,
  })
  expect(routeRequests).toBe(2)
})

it('shows not found for a missing server UUID', async () => {
  renderPage('00000000-0000-4000-8000-000000000999')
  await screen.findByRole('heading', { name: 'Рейс не найден' })
})

it.each([
  {
    driver: null,
    vehicle: null,
    select: 'Водитель',
    value: tripResponse.driver.id,
    changes: { driverId: tripResponse.driver.id },
    response: {
      driver: tripResponse.driver,
      vehicle: null,
      status: 'created' as const,
    },
  },
  {
    driver: null,
    vehicle: tripResponse.vehicle,
    select: 'Водитель',
    value: tripResponse.driver.id,
    changes: { driverId: tripResponse.driver.id },
    response: {
      driver: tripResponse.driver,
      vehicle: tripResponse.vehicle,
      status: 'assigned' as const,
    },
  },
  {
    driver: tripResponse.driver,
    vehicle: null,
    select: 'Автомобиль',
    value: tripResponse.vehicle.id,
    changes: { vehicleId: tripResponse.vehicle.id },
    response: {
      driver: tripResponse.driver,
      vehicle: tripResponse.vehicle,
      status: 'assigned' as const,
    },
  },
  {
    driver: tripResponse.driver,
    vehicle: tripResponse.vehicle,
    select: 'Водитель',
    value: '',
    changes: { driverId: null },
    response: {
      driver: null,
      vehicle: tripResponse.vehicle,
      status: 'created' as const,
    },
  },
  {
    driver: tripResponse.driver,
    vehicle: tripResponse.vehicle,
    select: 'Автомобиль',
    value: '',
    changes: { vehicleId: null },
    response: {
      driver: tripResponse.driver,
      vehicle: null,
      status: 'created' as const,
    },
  },
])(
  'assigns or clears $select through PATCH and uses the response status',
  async ({ driver, vehicle, select, value, changes, response }) => {
    let current: TripResponse = {
      ...tripResponse,
      driver,
      vehicle,
      status: driver && vehicle ? 'assigned' : 'created',
    }
    let saved: Record<string, unknown> | undefined
    fetch.mockImplementation(async (input) => {
      const req = input as Request
      if (new URL(req.url).pathname === `/api/trips/${tripResponse.id}`) {
        if (req.method === 'PATCH') {
          saved = await req.json()
          current = { ...current, ...response }
        }
        return Response.json(current)
      }
      return tripFixtureResponse(req)
    })
    renderPage()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Редактировать' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Редактирование рейса' })
    await waitFor(() =>
      expect(
        (within(dialog).getByLabelText(select) as HTMLSelectElement).disabled,
      ).toBe(false),
    )
    fireEvent.change(within(dialog).getByLabelText(select), {
      target: { value },
    })
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Сохранить изменения' }),
    )
    await waitFor(() => expect(dialog.hasAttribute('open')).toBe(false))
    expect(saved).toMatchObject(changes)
    const otherResource = select === 'Водитель' ? 'vehicleId' : 'driverId'
    expect(saved).not.toHaveProperty(otherResource)
    await waitFor(() =>
      expect(
        (screen.getByLabelText('Изменить статус') as HTMLSelectElement).value,
      ).toBe(response.status),
    )
    const information = screen.getByRole('region', { name: 'Общая информация' })
    if (!response.driver || !response.vehicle)
      expect(information.textContent).toContain('—')
  },
)

it('replaces an assigned Driver without changing the Vehicle', async () => {
  const replacement = {
    ...tripResponse.driver,
    id: '00000000-0000-4000-8000-000000000201',
    firstName: 'Пётр',
  }
  let saved: Record<string, unknown> | undefined
  fetch.mockImplementation(async (input) => {
    const req = input as Request
    if (new URL(req.url).pathname === '/api/drivers')
      return Response.json(httpPage([tripResponse.driver, replacement]))
    if (req.method === 'PATCH') {
      saved = await req.json()
      return Response.json({ ...tripResponse, driver: replacement })
    }
    return tripFixtureResponse(req)
  })
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Редактировать' }))
  const dialog = screen.getByRole('dialog', { name: 'Редактирование рейса' })
  await within(dialog).findByRole('option', { name: 'Пётр Петров' })
  fireEvent.change(within(dialog).getByLabelText('Водитель'), {
    target: { value: replacement.id },
  })
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Сохранить изменения' }),
  )
  await waitFor(() => expect(dialog.hasAttribute('open')).toBe(false))
  expect(saved).toMatchObject({ driverId: replacement.id })
  expect(saved).not.toHaveProperty('vehicleId')
})

it('starts through the real status endpoint, blocks duplicate actions and refreshes the status', async () => {
  let current: TripResponse = tripResponse
  let resolveStatus: (() => void) | undefined
  let statusRequests = 0
  fetch.mockImplementation(async (input) => {
    const req = input as Request
    const path = new URL(req.url).pathname
    if (path.endsWith('/status') && req.method === 'PATCH') {
      statusRequests += 1
      expect(await req.json()).toEqual({ status: 'intransit' })
      await new Promise<void>((resolve) => {
        resolveStatus = resolve
      })
      current = { ...current, status: 'intransit' }
      return Response.json(current)
    }
    if (path === `/api/trips/${tripResponse.id}`) return Response.json(current)
    return tripFixtureResponse(req)
  })
  renderPage()
  const select = (await screen.findByLabelText(
    'Изменить статус',
  )) as HTMLSelectElement
  expect(
    within(select)
      .getAllByRole('option')
      .map((option) => (option as HTMLOptionElement).value),
  ).toEqual(['assigned', 'intransit'])
  fireEvent.change(select, { target: { value: 'intransit' } })
  await waitFor(() => expect(resolveStatus).toBeDefined())
  expect(select.disabled).toBe(true)
  expect(
    (screen.getByRole('button', { name: 'Редактировать' }) as HTMLButtonElement)
      .disabled,
  ).toBe(true)
  fireEvent.change(select, { target: { value: 'intransit' } })
  expect(statusRequests).toBe(1)
  resolveStatus!()
  await waitFor(() => expect(select.value).toBe('intransit'))
  expect(
    within(select)
      .getAllByRole('option')
      .map((option) => (option as HTMLOptionElement).value),
  ).toEqual(['intransit', 'completed'])
  expect(
    (screen.getByRole('button', { name: 'Редактировать' }) as HTMLButtonElement)
      .disabled,
  ).toBe(true)
})

it.each([
  ['ROUTES_NOT_COMPLETED', 409, 'Завершите все маршруты'],
  ['INVALID_STATUS_TRANSITION', 409, 'Статус рейса изменился'],
  ['RESOURCE_NOT_FOUND', 404, 'Рейс больше не найден'],
  ['network', 0, 'Проверьте соединение'],
])(
  'displays %s without inventing a status change and allows retry',
  async (code, statusCode, message) => {
    let current: TripResponse = { ...tripResponse, status: 'intransit' }
    let failed = true
    fetch.mockImplementation(async (input) => {
      const req = input as Request
      const path = new URL(req.url).pathname
      if (path.endsWith('/status') && req.method === 'PATCH') {
        if (failed) {
          failed = false
          if (code === 'network') throw new Error('offline')
          return Response.json(
            { code, message: 'Backend rejected' },
            { status: Number(statusCode) },
          )
        }
        current = { ...current, status: 'completed' }
        return Response.json(current)
      }
      if (path === `/api/trips/${tripResponse.id}`)
        return Response.json(current)
      return tripFixtureResponse(req)
    })
    renderPage()
    const select = (await screen.findByLabelText(
      'Изменить статус',
    )) as HTMLSelectElement
    fireEvent.change(select, { target: { value: 'completed' } })
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(String(message)),
    )
    expect(select.value).toBe('intransit')
    await waitFor(() => expect(select.disabled).toBe(false))
    fireEvent.change(select, { target: { value: 'completed' } })
    await waitFor(() => expect(select.value).toBe('completed'))
    expect(select.disabled).toBe(true)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(within(select).getAllByRole('option')).toHaveLength(1)
  },
)

it('refreshes stale status after a transition conflict and removes unavailable actions', async () => {
  let current: TripResponse = tripResponse
  fetch.mockImplementation(async (input) => {
    const req = input as Request
    const path = new URL(req.url).pathname
    if (path.endsWith('/status') && req.method === 'PATCH') {
      current = { ...current, driver: null, status: 'created' }
      return Response.json(
        { code: 'INVALID_STATUS_TRANSITION', message: 'Stale status' },
        { status: 409 },
      )
    }
    if (path === `/api/trips/${tripResponse.id}`) return Response.json(current)
    return tripFixtureResponse(req)
  })
  renderPage()
  const select = (await screen.findByLabelText(
    'Изменить статус',
  )) as HTMLSelectElement
  fireEvent.change(select, { target: { value: 'intransit' } })
  await waitFor(() => expect(select.value).toBe('created'))
  expect(select.disabled).toBe(true)
  expect(within(select).getAllByRole('option')).toHaveLength(1)
  expect(screen.getByRole('alert').textContent).toContain(
    'Статус рейса изменился',
  )
})

it('disables saving after a concurrent execution-start conflict while keeping the draft visible', async () => {
  let current: TripResponse = tripResponse
  fetch.mockImplementation(async (input) => {
    const req = input as Request
    const path = new URL(req.url).pathname
    if (path === `/api/trips/${tripResponse.id}`) {
      if (req.method === 'PATCH') {
        current = { ...current, status: 'intransit' }
        return Response.json(
          { code: 'TRIP_STARTED', message: 'Already started' },
          { status: 409 },
        )
      }
      return Response.json(current)
    }
    return tripFixtureResponse(req)
  })
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Редактировать' }))
  const dialog = screen.getByRole('dialog', { name: 'Редактирование рейса' })
  fireEvent.change(
    within(dialog).getByLabelText('Комментарий / особые условия'),
    { target: { value: 'Keep this draft' } },
  )
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Сохранить изменения' }),
  )
  expect((await within(dialog).findByRole('alert')).textContent).toContain(
    'Рейс уже начат или завершён',
  )
  await waitFor(() =>
    expect(
      (
        within(dialog).getByRole('button', {
          name: 'Сохранить изменения',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true),
  )
  expect(
    (
      within(dialog).getByLabelText(
        'Комментарий / особые условия',
      ) as HTMLTextAreaElement
    ).value,
  ).toBe('Keep this draft')
  expect(
    (
      within(dialog).getByRole('button', {
        name: 'Отмена',
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false)
})
