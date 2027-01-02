import {
  httpPage,
  makeTripStore,
  tripFixtureResponse,
  tripResponse,
} from '@/test/tripFixtures'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { baseApi } from '@/shared/api'

import TripsPage from './TripsPage'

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
const renderPage = (url = '/trips') =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <TripsPage />
      </MemoryRouter>
    </Provider>,
  )

it.each([
  [
    '2026-12-10T08:00:00Z',
    '2026-12-10T11:00:00Z',
    '08:00–11:00',
    '10.12.2026 08:00–10.12.2026 11:00',
  ],
  [
    '2026-12-10T21:00:00Z',
    '2026-12-11T02:00:00Z',
    '21:00–02:00',
    '10.12.2026 21:00–11.12.2026 02:00',
  ],
  [
    '2026-12-10T22:00:00Z',
    '2026-12-12T06:00:00Z',
    '22:00–06:00',
    '10.12.2026 22:00–12.12.2026 06:00',
  ],
])(
  'shows only clock times for %s to %s and keeps the full interval in the title',
  async (startsAt, endsAt, interval, fullInterval) => {
    fetch.mockResolvedValue(
      Response.json(
        httpPage(
          [{ ...tripResponse, startsAt, endsAt, routeCount: 2 }],
          1,
          1,
          5,
        ),
      ),
    )
    renderPage()
    const time = await screen.findByText(interval)
    expect(time.getAttribute('title')).toBe(fullInterval)
    expect(time.closest('td')?.textContent).toBe(interval)
    expect(
      screen.getByRole('columnheader', { name: 'Дата начала' }),
    ).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Время' })).toBeTruthy()
  },
)

it('uses server pagination and URL filters and shows multiday data with technical links', async () => {
  fetch.mockImplementation(async (input) => {
    const page = Number(
      new URL((input as Request).url).searchParams.get('page'),
    )
    return Response.json(
      httpPage([{ ...tripResponse, routeCount: 2 }], 7, page, 5),
    )
  })
  renderPage('/trips?search=Петров&startDate=2026-12-10&status=assigned')
  const link = await screen.findByRole('link', { name: tripResponse.number })
  expect(link.getAttribute('href')).toBe(`/trips/${tripResponse.id}`)
  expect(screen.getByText('22:00–06:00').getAttribute('title')).toBe(
    '10.12.2026 22:00–12.12.2026 06:00',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  await screen.findByText('Показано 6–6 из 7 рейсов')
  expect(
    Object.fromEntries(
      new URL((fetch.mock.calls.at(-1)![0] as Request).url).searchParams,
    ),
  ).toMatchObject({
    page: '2',
    search: 'Петров',
    dateFrom: '2026-12-10',
    status: 'assigned',
  })
  fireEvent.change(screen.getByRole('searchbox', { name: 'Поиск' }), {
    target: { value: 'TEST' },
  })
  await waitFor(() =>
    expect(
      new URL((fetch.mock.calls.at(-1)![0] as Request).url).searchParams.get(
        'page',
      ),
    ).toBe('1'),
  )
})

it('distinguishes a server error from an empty list and retries', async () => {
  fetch.mockResolvedValueOnce(
    Response.json(
      { code: 'INTERNAL_ERROR', message: 'Unavailable' },
      { status: 500 },
    ),
  )
  renderPage()
  await screen.findByRole('alert')
  expect(screen.queryByText('Рейсов пока нет')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Повторить попытку' }))
  await screen.findByRole('link', { name: tripResponse.number })
})

it('recovers from a page that no longer exists while preserving filters', async () => {
  fetch.mockResolvedValueOnce(Response.json(httpPage([], 1, 99, 5)))
  renderPage('/trips?page=99&status=assigned')
  fireEvent.click(
    await screen.findByRole('button', { name: 'На первую страницу' }),
  )
  await screen.findByRole('link', { name: tripResponse.number })
  expect(
    new URL((fetch.mock.calls.at(-1)![0] as Request).url).searchParams.get(
      'status',
    ),
  ).toBe('assigned')
})

it('shows the Trips empty state for a successful empty API response without filters', async () => {
  fetch.mockResolvedValueOnce(Response.json(httpPage([], 0, 1, 5)))
  renderPage()

  expect(await screen.findByText('Рейсов пока нет')).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText('Маршрутов пока нет')).toBeNull()
})

it.each([
  [null, null],
  [tripResponse.driver, null],
  [null, tripResponse.vehicle],
])('renders planned Trips with nullable resources', async (driver, vehicle) => {
  fetch.mockImplementation(async () =>
    Response.json(
      httpPage([
        { ...tripResponse, driver, vehicle, status: 'created', routeCount: 2 },
      ]),
    ),
  )
  renderPage('/trips?status=created')
  await screen.findByRole('link', { name: tripResponse.number })
  const table = screen.getByRole('table', { name: 'Рейсы' })
  expect(table.textContent).toContain('Создан')
  expect(table.textContent).toContain('—')
  if (driver) expect(table.textContent).toContain('Иван Петров')
  if (vehicle) expect(table.textContent).toContain('TEST-1')
})
