import {
  installDialogTestMethods,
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
const renderPage = () =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/trips/new']}>
        <AppRouter />
      </MemoryRouter>
    </Provider>,
  )
const fillDraft = async () => {
  await screen.findByLabelText('Водитель')
  fireEvent.change(screen.getByLabelText('Дата рейса'), {
    target: { value: '2026-12-10' },
  })
  fireEvent.change(screen.getByLabelText('Дата окончания'), {
    target: { value: '2026-12-12' },
  })
  fireEvent.change(screen.getByLabelText('Время начала'), {
    target: { value: '22:00' },
  })
  fireEvent.change(screen.getByLabelText('Время окончания'), {
    target: { value: '06:00' },
  })
  fireEvent.change(screen.getByLabelText('Водитель'), {
    target: { value: tripResponse.driver.id },
  })
  fireEvent.change(screen.getByLabelText('Транспортное средство'), {
    target: { value: tripResponse.vehicle.id },
  })
  fireEvent.change(screen.getByLabelText('Комментарий / особые условия'), {
    target: { value: 'Draft note' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Добавить маршрут' }))
  const selector = screen.getByRole('dialog', {
    name: 'Добавить маршруты в рейс',
  })
  fireEvent.click(
    await within(selector).findByRole('checkbox', {
      name: `Выбрать ${tripRoutes[1].number}`,
    }),
  )
  fireEvent.click(
    within(selector).getByRole('checkbox', {
      name: `Выбрать ${tripRoutes[0].number}`,
    }),
  )
  fireEvent.click(
    within(selector).getByRole('button', { name: 'Добавить в рейс' }),
  )
  await screen.findByRole('table', { name: 'Маршруты в черновике' })
}

it('creates a multiday Trip with real references in the selected order and opens server Details', async () => {
  renderPage()
  await fillDraft()
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить рейс' }))
  const dialog = await screen.findByRole('dialog', { name: 'Рейс сохранён' })
  const post = fetch.mock.calls
    .map(([request]) => request as Request)
    .find((request) => request.method === 'POST')!
  expect(await post.clone().json()).toMatchObject({
    startsAt: '2026-12-10T22:00:00.000Z',
    endsAt: '2026-12-12T06:00:00.000Z',
    routeIds: [tripRoutes[1].id, tripRoutes[0].id],
    driverId: tripResponse.driver.id,
    vehicleId: tripResponse.vehicle.id,
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Открыть рейс' }))
  await screen.findByRole('heading', { name: `Рейс ${tripResponse.number}` })
})

it.each([400, 404, 409, 500, 'network'] as const)(
  'keeps the complete draft and allows retry after %s',
  async (failure) => {
    fetch.mockImplementation(async (input) => {
      if ((input as Request).method === 'POST') {
        if (failure === 'network') throw new Error('offline')
        return Response.json(
          {
            code:
              failure === 409 ? 'ROUTE_ALREADY_ASSIGNED' : 'VALIDATION_ERROR',
            message: 'Save failed',
            ...(failure === 400
              ? {
                  details: [
                    {
                      field: 'driverId',
                      code: 'INVALID_VALUE',
                      message: 'Invalid driver',
                    },
                  ],
                }
              : {}),
          },
          { status: failure },
        )
      }
      return tripFixtureResponse(input as Request)
    })
    renderPage()
    await fillDraft()
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить рейс' }))
    await waitFor(() =>
      expect(screen.getAllByRole('alert').length).toBeGreaterThan(0),
    )
    expect(
      (screen.getByLabelText('Дата окончания') as HTMLInputElement).value,
    ).toBe('2026-12-12')
    expect((screen.getByLabelText('Водитель') as HTMLSelectElement).value).toBe(
      tripResponse.driver.id,
    )
    expect(
      (
        screen.getByLabelText(
          'Комментарий / особые условия',
        ) as HTMLTextAreaElement
      ).value,
    ).toBe('Draft note')
    const rows = within(
      screen.getByRole('table', { name: 'Маршруты в черновике' }),
    ).getAllByRole('row')
    expect(rows[1].textContent).toContain(tripRoutes[1].number)
    expect(rows[2].textContent).toContain(tripRoutes[0].number)
    fetch.mockImplementation((input) => tripFixtureResponse(input as Request))
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить рейс' }))
    await screen.findByRole('dialog', { name: 'Рейс сохранён' })
  },
)

it('rejects end-before-start locally and does not send an invalid POST', async () => {
  renderPage()
  await fillDraft()
  fireEvent.change(screen.getByLabelText('Дата окончания'), {
    target: { value: '2026-12-09' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить рейс' }))
  await screen.findByText('Окончание рейса должно быть позже начала')
  expect(
    fetch.mock.calls.some(
      ([request]) => (request as Request).method === 'POST',
    ),
  ).toBe(false)
})

it('retries failed reference loading without requiring mock Drivers or Vehicles', async () => {
  fetch.mockImplementation(async () =>
    Response.json({ message: 'Unavailable' }, { status: 500 }),
  )
  renderPage()
  await screen.findByRole('alert')
  fetch.mockImplementation((input) => tripFixtureResponse(input as Request))
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
  await screen.findByLabelText('Водитель')
})

it.each([
  [false, false],
  [true, false],
  [false, true],
  [true, true],
])(
  'saves with optional resources (driver %s, vehicle %s) and displays the server status',
  async (hasDriver, hasVehicle) => {
    fetch.mockImplementation(async (input) => {
      const req = input as Request
      if (
        req.method === 'POST' ||
        new URL(req.url).pathname === `/api/trips/${tripResponse.id}`
      )
        return Response.json(
          {
            ...tripResponse,
            driver: hasDriver ? tripResponse.driver : null,
            vehicle: hasVehicle ? tripResponse.vehicle : null,
            status: hasDriver && hasVehicle ? 'assigned' : 'created',
          },
          { status: req.method === 'POST' ? 201 : 200 },
        )
      return tripFixtureResponse(req)
    })
    renderPage()
    await fillDraft()
    if (!hasDriver)
      fireEvent.change(screen.getByLabelText('Водитель'), {
        target: { value: '' },
      })
    if (!hasVehicle)
      fireEvent.change(screen.getByLabelText('Транспортное средство'), {
        target: { value: '' },
      })
    expect(
      (screen.getByLabelText('Статус') as HTMLSelectElement).selectedOptions[0]
        .textContent,
    ).toBe('Определится при сохранении')
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить рейс' }))
    const dialog = await screen.findByRole('dialog', { name: 'Рейс сохранён' })
    const req = fetch.mock.calls
      .map(([input]) => input as Request)
      .find((req) => req.method === 'POST')!
    expect(await req.clone().json()).toMatchObject({
      driverId: hasDriver ? tripResponse.driver.id : null,
      vehicleId: hasVehicle ? tripResponse.vehicle.id : null,
    })
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Открыть рейс' }),
    )
    const status = (await screen.findByLabelText(
      'Изменить статус',
    )) as HTMLSelectElement
    expect(status.value).toBe(hasDriver && hasVehicle ? 'assigned' : 'created')
    expect(
      screen.getByRole('region', { name: 'Общая информация' }).textContent,
    ).toContain(hasDriver ? 'Иван Петров' : '—')
  },
)
