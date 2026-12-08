import { configureStore } from '@reduxjs/toolkit'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { RouteListResponse, RouteSummary } from '@/entities/route'

import { baseApi } from '@/shared/api'

import RoutesPage from './RoutesPage'

const route: RouteSummary = {
  id: '00000000-0000-4000-8000-000000000001',
  number: 'MR-000123',
  date: '2026-11-02',
  startPoint: {
    id: '00000000-0000-4000-8000-000000000002',
    type: 'distribution-center',
    name: 'РЦ Северный',
  },
  endPoint: {
    id: '00000000-0000-4000-8000-000000000003',
    type: 'logistics-point',
    name: 'Центральный',
  },
  startTime: '09:00',
  endTime: '10:00',
  status: 'created',
}
const response: RouteListResponse = {
  items: [route],
  total: 1,
  page: 1,
  limit: 5,
}
const fetch = vi.fn<typeof globalThis.fetch>()
let store: ReturnType<typeof makeStore>
const makeStore = () =>
  configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  })
const Location = () => <span aria-label="URL">{useLocation().search}</span>
const renderPage = (url = '/routes') =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <RoutesPage />
        <Location />
      </MemoryRouter>
    </Provider>,
  )
const lastParams = () =>
  new URL(
    fetch.mock.calls.at(-1)![0] instanceof Request
      ? (fetch.mock.calls.at(-1)![0] as Request).url
      : String(fetch.mock.calls.at(-1)![0]),
  ).searchParams

beforeEach(() => {
  store = makeStore()
  fetch.mockReset().mockImplementation(async () => Response.json(response))
  vi.stubGlobal('fetch', fetch)
})
afterEach(() => {
  store.dispatch(baseApi.util.resetApiState())
  vi.unstubAllGlobals()
})

it('loads the HTTP page, displays summaries and uses technical UUID links', async () => {
  renderPage()
  expect(screen.getByText('Загрузка маршрутов')).toBeTruthy()
  const link = await screen.findByRole('link', { name: route.number })
  expect(link.getAttribute('href')).toBe(`/routes/${route.id}`)
  expect(screen.getByText('РЦ Северный')).toBeTruthy()
  expect(screen.getByText('Показано 1–1 из 1 маршрутов')).toBeTruthy()
  expect(Object.fromEntries(lastParams())).toEqual({ page: '1', limit: '5' })
  expect(new URL((fetch.mock.calls[0][0] as Request).url).pathname).toBe(
    '/api/routes',
  )
})

it('passes URL filters to the server and renders its result without local filtering', async () => {
  renderPage(
    '/routes?search=server-search&startDate=2026-11-01&endDate=2026-11-03&status=assigned',
  )
  // The response is deliberately different from the requested status/search.
  // The server owns filtering; the frontend must render the returned page.
  await screen.findByRole('link', { name: route.number })
  expect(Object.fromEntries(lastParams())).toEqual({
    page: '1',
    limit: '5',
    search: 'server-search',
    dateFrom: '2026-11-01',
    dateTo: '2026-11-03',
    status: 'assigned',
  })
})

it('requests page two and shows the server total without slicing the returned page', async () => {
  fetch.mockImplementation(async (input) => {
    const page = Number(
      new URL((input as Request).url).searchParams.get('page'),
    )
    return Response.json({
      ...response,
      items: [{ ...route, number: `MR-page-${page}` }],
      total: 7,
      page,
    })
  })
  renderPage()
  await screen.findByRole('link', { name: 'MR-page-1' })
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  await screen.findByRole('link', { name: 'MR-page-2' })
  expect(screen.getByText('Показано 6–6 из 7 маршрутов')).toBeTruthy()
  expect(lastParams().get('page')).toBe('2')
  expect(screen.getByLabelText('URL').textContent).toBe('?page=2')
  expect(screen.queryByRole('link', { name: 'MR-page-1' })).toBeNull()
})

it.each([
  ['Поиск', 'server', 'search'],
  ['Статус', 'assigned', 'status'],
  ['Начальная дата', '2026-11-01', 'dateFrom'],
  ['Конечная дата', '2026-11-03', 'dateTo'],
])(
  'resets pagination and sends the changed %s filter',
  async (label, value, param) => {
    renderPage('/routes?page=2')
    await screen.findByRole('table')
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
    await waitFor(() => expect(lastParams().get(param)).toBe(value))
    expect(lastParams().get('page')).toBe('1')
    expect(
      new URLSearchParams(screen.getByLabelText('URL').textContent ?? '').has(
        'page',
      ),
    ).toBe(false)
  },
)

it('resets search, dates, status and page while retaining unrelated URL parameters', async () => {
  renderPage(
    '/routes?search=test&startDate=2026-11-02&endDate=2026-11-01&status=assigned&page=2&keep=yes',
  )
  await screen.findByRole('table')
  expect(screen.getByRole('alert').textContent).toContain('Начальная дата')
  expect(lastParams().has('dateFrom')).toBe(false)
  expect(lastParams().has('dateTo')).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Сбросить фильтры' }))
  await waitFor(() =>
    expect(Object.fromEntries(lastParams())).toEqual({ page: '1', limit: '5' }),
  )
  expect(screen.getByLabelText('URL').textContent).toBe('?keep=yes')
  expect(screen.queryByRole('alert')).toBeNull()
})

it.each([
  ['/routes', 'Маршрутов пока нет'],
  ['/routes?search=missing', 'По выбранным условиям маршруты не найдены.'],
])('shows a successful empty response for %s', async (url, message) => {
  fetch.mockResolvedValue(Response.json({ ...response, items: [], total: 0 }))
  renderPage(url)
  expect(await screen.findByText(message)).toHaveProperty(
    'textContent',
    message,
  )
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('can recover from an out-of-range URL page', async () => {
  fetch.mockResolvedValueOnce(
    Response.json({ ...response, items: [], page: 99 }),
  )
  renderPage('/routes?page=99')
  fireEvent.click(
    await screen.findByRole('button', { name: 'На первую страницу' }),
  )
  await screen.findByRole('link', { name: route.number })
  expect(lastParams().get('page')).toBe('1')
})

it('shows API errors instead of an empty state and retries the same request', async () => {
  fetch.mockResolvedValueOnce(
    Response.json(
      { code: 'INTERNAL_ERROR', message: 'Unavailable' },
      { status: 500 },
    ),
  )
  renderPage('/routes?search=test')
  expect((await screen.findByRole('alert')).textContent).toContain(
    'Не удалось загрузить маршруты',
  )
  expect(screen.queryByRole('status')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Повторить попытку' }))
  await screen.findByRole('link', { name: route.number })
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(lastParams().get('search')).toBe('test')
})

it('keeps the breadcrumb and time interval help', async () => {
  renderPage()
  const table = await screen.findByRole('table')
  expect(
    within(screen.getByRole('navigation', { name: 'Хлебные крошки' }))
      .getByRole('link', { name: 'Главная' })
      .getAttribute('href'),
  ).toBe('/')
  fireEvent.focus(
    within(table).getByRole('button', {
      name: 'О временном интервале маршрута',
    }),
  )
  expect(screen.getByRole('tooltip').textContent).toContain(
    'Временной интервал',
  )
})

it('retains the current page when a background refetch fails', async () => {
  renderPage()
  await screen.findByRole('link', { name: route.number })
  fetch.mockImplementation(async () =>
    Response.json(
      { code: 'INTERNAL_ERROR', message: 'Unavailable' },
      { status: 500 },
    ),
  )
  act(() => {
    store.dispatch(
      baseApi
        .enhanceEndpoints({ addTagTypes: ['Route'] })
        .util.invalidateTags(['Route']),
    )
  })
  await screen.findByRole('alert')
  expect(screen.getByRole('link', { name: route.number })).toBeTruthy()
  expect(screen.queryByText('Маршрутов пока нет')).toBeNull()
})

it('hides the previous result while a different filter request is pending', async () => {
  renderPage()
  await screen.findByRole('link', { name: route.number })
  let respond: (response: Response) => void = () => {
    throw new Error('Request has not started')
  }
  fetch.mockImplementation(
    () =>
      new Promise<Response>((resolve) => {
        respond = resolve
      }),
  )
  fireEvent.change(screen.getByRole('searchbox', { name: 'Поиск' }), {
    target: { value: 'missing' },
  })
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('link', { name: route.number })).toBeNull()
  expect(screen.getByText('Загрузка маршрутов')).toBeTruthy()
  await act(async () => {
    respond(Response.json({ ...response, items: [], total: 0 }))
  })
  expect(
    await screen.findByText('По выбранным условиям маршруты не найдены.'),
  ).toBeTruthy()
})
