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
    driverId: tripResponse.driver.id,
    vehicleId: tripResponse.vehicle.id,
    routeIds: tripResponse.routes.map(({ id }) => id),
    comment: 'New comment',
  })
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
