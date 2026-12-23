import { driverSnapshotApi } from '@/entities/driver/api/directoryApi'
import { vehicleSnapshotApi } from '@/entities/vehicle/api/directoryApi'
import { configureStore } from '@reduxjs/toolkit'
import {
  fireEvent,
  act,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest'

import { resetMockDistributionCenters } from '@/entities/distribution-center/api/mockSource'
import { resetMockDrivers } from '@/entities/driver/api/mockSource'
import { resetMockLogisticsPoints } from '@/entities/logistics-point/api/mockSource'
import { resetMockVehicles } from '@/entities/vehicle/api/mockSource'

import { baseApi } from '@/shared/api'

import DirectoriesPage from './DirectoriesPage'

const methods = ['showModal', 'close'] as const
const descriptors = methods.map((name) =>
  Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name),
)
const hidePopover = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'hidePopover',
)
beforeAll(() => {
  for (const name of methods)
    Object.defineProperty(HTMLDialogElement.prototype, name, {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = name === 'showModal'
      },
    })
  Object.defineProperty(HTMLElement.prototype, 'hidePopover', {
    configurable: true,
    value: () => {},
  })
})
afterAll(() => {
  methods.forEach((name, index) => {
    const descriptor = descriptors[index]
    if (descriptor)
      Object.defineProperty(HTMLDialogElement.prototype, name, descriptor)
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name)
  })
  if (hidePopover)
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', hidePopover)
  else Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover')
})
const drivers = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    code: 'В-0001',
    firstName: 'Иван',
    lastName: 'Тестовый',
    middleName: null,
    phone: '1234567',
    status: 'unavailable',
  },
]
const vehicles = [
  {
    id: '00000000-0000-4000-8000-000000000002',
    code: 'ТС-0001',
    registrationNumber: 'А001АА',
    type: 'Фургон',
    maxWeightKg: 1000,
    maxVolumeM3: 12.5,
    status: 'available',
  },
]
let serverDrivers = drivers.map((item) => ({ ...item }))
let serverVehicles = vehicles.map((item) => ({ ...item }))
const fetch = vi.fn<typeof globalThis.fetch>()
let store: ReturnType<typeof makeStore>
const makeStore = () =>
  configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  })
const respond = async (input: RequestInfo | URL) => {
  const url = new URL((input as Request).url)
  const items = url.pathname === '/api/drivers' ? serverDrivers : serverVehicles
  const page = Number(url.searchParams.get('page') ?? 1),
    limit = Number(url.searchParams.get('limit') ?? 5)
  const search = url.searchParams.get('search')?.toLowerCase() ?? ''
  const filtered = items.filter((item) =>
    Object.values(item).join(' ').toLowerCase().includes(search),
  )
  return Response.json({
    items: filtered.slice((page - 1) * limit, page * limit),
    total: filtered.length,
    page,
    limit,
  })
}
beforeEach(() => {
  serverDrivers = drivers.map((item) => ({ ...item }))
  serverVehicles = vehicles.map((item) => ({ ...item }))
  resetMockDistributionCenters()
  resetMockLogisticsPoints()
  resetMockDrivers()
  resetMockVehicles()
  store = makeStore()
  fetch.mockReset().mockImplementation(respond)
  vi.stubGlobal('fetch', fetch)
})
afterEach(() => {
  store.dispatch(baseApi.util.resetApiState())
  vi.unstubAllGlobals()
})
const renderPage = (url = '/directories') =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <DirectoriesPage />
      </MemoryRouter>
    </Provider>,
  )

it('switches directories, searches codes, paginates and keeps card counts independent of search', async () => {
  renderPage()
  await screen.findByText('РЦ-0001')
  fireEvent.click(screen.getByRole('button', { name: '2' }))
  await screen.findByText('РЦ-0006')
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
    { target: { value: 'РЦ-0002' } },
  )
  await screen.findByText('РЦ-0002')
  expect(screen.queryByText('РЦ-0006')).toBeNull()
  expect(
    within(screen.getByRole('button', { name: 'РЦ' })).getByText('Записей: 8'),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Водители' }))
  await screen.findByText('В-0001')
  expect(screen.getByText('Тестовый Иван')).toBeTruthy()
  expect(screen.getByText('Недоступен')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Транспортные средства' }))
  await screen.findByText('ТС-0001')
  expect(screen.getByText('12.5')).toBeTruthy()
  expect(
    fetch.mock.calls.every(
      ([request]) => (request as Request).method === 'GET',
    ),
  ).toBe(true)
})
it('creates and edits a mock point, updates counts and preserves its code', async () => {
  renderPage('/directories?directory=logistics-points')
  await screen.findByText('ЛТ-0001')
  fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(screen.getAllByText('Выберите статус').length).toBeGreaterThan(0)
  for (const [label, value] of [
    ['Название логистической точки', 'Новая точка'],
    ['Город', 'Тверь'],
    ['Адрес', 'Улица 1'],
    ['Время приёмки транспорта', 'Приём с 10 до 16'],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.change(screen.getByLabelText('Статус'), {
    target: { value: 'unavailable' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await screen.findByText('ЛТ-0009')
  expect(
    screen.getByRole('button', { name: '2' }).getAttribute('aria-current'),
  ).toBe('page')
  expect(screen.getByText('Показано 6–9 из 9')).toBeTruthy()
  expect(
    within(
      screen.getByRole('button', { name: 'Логистические точки' }),
    ).getByText('Записей: 9'),
  ).toBeTruthy()
  const row = screen.getByText('ЛТ-0009').closest('tr')!
  fireEvent.click(
    within(row).getByRole('menuitem', { name: 'Редактировать', hidden: true }),
  )
  expect(
    (screen.getByLabelText('Время приёмки транспорта') as HTMLInputElement)
      .value,
  ).toBe('Приём с 10 до 16')
  fireEvent.change(screen.getByLabelText('Город'), {
    target: { value: 'Казань' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await screen.findByText('Казань')
  expect(screen.getByText('ЛТ-0009')).toBeTruthy()
})
it('creates a temporary driver from the real list without POST or leaking into backend references', async () => {
  renderPage('/directories?directory=drivers')
  await screen.findByText('В-0001')
  fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))
  for (const [label, value] of [
    ['Фамилия', 'Новый'],
    ['Имя', 'Водитель'],
    ['Телефон', '7654321'],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.change(screen.getByLabelText('Статус'), {
    target: { value: 'available' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('В-LOCAL-0001')
  expect(drivers).toHaveLength(1)
  expect(
    fetch.mock.calls.every(
      ([request]) => (request as Request).method === 'GET',
    ),
  ).toBe(true)
})
it('shows real API errors, retries and never substitutes mock data after a temporary write', async () => {
  renderPage('/directories?directory=drivers')
  await screen.findByText('В-0001')
  fireEvent.click(
    screen.getByRole('menuitem', { name: 'Редактировать', hidden: true }),
  )
  fireEvent.change(screen.getByLabelText('Телефон'), {
    target: { value: '7890123' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('7890123')
  fetch.mockImplementation(async () =>
    Response.json(
      { code: 'INTERNAL_ERROR', message: 'Failure' },
      { status: 500 },
    ),
  )
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
    { target: { value: 'В-0001' } },
  )
  await act(async () => {
    await store.dispatch(
      driverSnapshotApi.endpoints.getDriversSnapshot.initiate(undefined, {
        forceRefetch: true,
        subscribe: false,
      }),
    )
  })
  await screen.findByText('Не удалось загрузить справочник')
  expect(screen.getByRole('table')).toBeTruthy()
  expect(screen.getByText('7890123')).toBeTruthy()
  fetch.mockImplementation(respond)
  fireEvent.click(screen.getByRole('button', { name: 'Повторить попытку' }))
  await screen.findByText('7890123')
})
it('distinguishes no search results from a page outside the result range', async () => {
  renderPage('/directories?page=999')
  await screen.findByText('На этой странице записей нет')
  fireEvent.click(screen.getByRole('button', { name: 'На первую страницу' }))
  await screen.findByText('РЦ-0001')
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
    { target: { value: 'Не существует' } },
  )
  await screen.findByText('По вашему запросу ничего не найдено')
})

it('creates and edits a vehicle with free input and fractional volume', async () => {
  renderPage('/directories?directory=vehicles')
  await screen.findByText('ТС-0001')
  fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))
  fireEvent.change(screen.getByLabelText('Госномер'), {
    target: { value: 'NEW-TEST-123' },
  })
  fireEvent.change(screen.getByRole('combobox', { name: 'Тип транспорта' }), {
    target: { value: 'Новый свободный тип' },
  })
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Тип транспорта' }), {
    key: 'Tab',
  })
  fireEvent.change(screen.getByLabelText('Максимальный вес, кг'), {
    target: { value: '1200' },
  })
  fireEvent.change(screen.getByLabelText('Максимальный объём, м³'), {
    target: { value: '17.25' },
  })
  fireEvent.change(screen.getByLabelText('Статус'), {
    target: { value: 'unavailable' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('ТС-LOCAL-0001')
  const row = screen.getByText('ТС-LOCAL-0001').closest('tr')!
  expect(within(row).getByText('17.25')).toBeTruthy()
  fireEvent.click(
    within(row).getByRole('menuitem', { name: 'Редактировать', hidden: true }),
  )
  fireEvent.change(screen.getByLabelText('Госномер'), {
    target: { value: 'UPDATED-TEST-123' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('UPDATED-TEST-123')
  expect(screen.getByText('ТС-LOCAL-0001')).toBeTruthy()
})
it('shows loading and empty real lists without substituting demo records', async () => {
  const pending: { resolve: (response: Response) => void; limit: number }[] = []
  fetch.mockImplementation(
    (input) =>
      new Promise<Response>((resolve) => {
        const url = new URL((input as Request).url)
        pending.push({ resolve, limit: Number(url.searchParams.get('limit')) })
      }),
  )
  renderPage('/directories?directory=drivers')
  expect(screen.getByText('Загрузка справочника')).toBeTruthy()
  await waitFor(() => expect(pending).toHaveLength(3))
  for (const { resolve, limit } of pending)
    resolve(Response.json({ items: [], total: 0, page: 1, limit }))
  await screen.findByText('В справочнике пока нет записей')
  expect(screen.queryByText('В-0001')).toBeNull()
})

it('refreshes real server records after local edits, preserves only the edited fields, and updates counts', async () => {
  renderPage('/directories?directory=drivers')
  await screen.findByText('В-0001')
  fireEvent.click(
    screen.getByRole('menuitem', { name: 'Редактировать', hidden: true }),
  )
  fireEvent.change(screen.getByLabelText('Телефон'), {
    target: { value: '+1 202 555 0100' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('+1 202 555 0100')
  serverDrivers = [
    { ...drivers[0], lastName: 'Серверный' },
    ...Array.from({ length: 6 }, (_, i) => ({
      ...drivers[0],
      id: `server-${i}`,
      code: `В-01${String(i).padStart(2, '0')}`,
      lastName: `Новый ${i}`,
    })),
  ]
  await act(async () => {
    await store.dispatch(
      driverSnapshotApi.endpoints.getDriversSnapshot.initiate(undefined, {
        forceRefetch: true,
        subscribe: false,
      }),
    )
  })
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
    { target: { value: 'В-0105' } },
  )
  await screen.findByText('В-0105')
  expect(screen.queryByText('В-0001')).toBeNull()
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
    { target: { value: 'Серверный' } },
  )
  await screen.findByText('Серверный Иван')
  expect(screen.getByText('+1 202 555 0100')).toBeTruthy()
  fireEvent.click(
    screen.getByRole('menuitem', { name: 'Редактировать', hidden: true }),
  )
  fireEvent.change(screen.getByLabelText('Телефон'), {
    target: { value: '+1 202 555 0101' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('+1 202 555 0101')
  await waitFor(() =>
    expect(
      within(screen.getByRole('button', { name: 'Водители' })).getByText(
        'Записей: 7',
      ),
    ).toBeTruthy(),
  )
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
    { target: { value: 'В-' } },
  )
  await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(6))
  fireEvent.click(screen.getByRole('button', { name: '2' }))
  await screen.findByText('Показано 6–7 из 7')
})
it('shows fresh vehicle fields while retaining a locally edited registration', async () => {
  renderPage('/directories?directory=vehicles')
  await screen.findByText('ТС-0001')
  fireEvent.click(
    screen.getByRole('menuitem', { name: 'Редактировать', hidden: true }),
  )
  fireEvent.change(screen.getByLabelText('Госномер'), {
    target: { value: 'LOCAL-1' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('LOCAL-1')
  serverVehicles = [
    { ...vehicles[0], maxVolumeM3: 99.25 },
    {
      ...vehicles[0],
      id: 'server-vehicle',
      code: 'ТС-0100',
      registrationNumber: 'SERVER-1',
    },
  ]
  await act(async () => {
    await store.dispatch(
      vehicleSnapshotApi.endpoints.getVehiclesSnapshot.initiate(undefined, {
        forceRefetch: true,
        subscribe: false,
      }),
    )
  })
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
    { target: { value: 'LOCAL-1' } },
  )
  await screen.findByText('99.25')
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
    { target: { value: 'ТС-0100' } },
  )
  await screen.findByText('SERVER-1')
})

it.each([
  ['distribution-centers', 'РЦ', 'Название РЦ'],
  ['logistics-points', 'ЛТ', 'Название логистической точки'],
])('keeps the %s row in place after renaming', async (kind, prefix, label) => {
  renderPage(`/directories?directory=${kind}`)
  await screen.findByText(`${prefix}-0001`)
  const order = () =>
    Array.from(screen.getByRole('table').querySelectorAll('tbody tr')).map(
      (row) => row.querySelector('td')!.textContent,
    )
  const before = order()
  const row = screen.getByText(`${prefix}-0002`).closest('tr')!
  fireEvent.click(
    within(row).getByRole('menuitem', { name: 'Редактировать', hidden: true }),
  )
  fireEvent.change(screen.getByLabelText(label), {
    target: { value: 'Я теперь последний по названию' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('Я теперь последний по названию')
  expect(order()).toEqual(before)
})
it.each(['drivers', 'vehicles'])(
  'keeps %s server pagination and order instead of sorting one downloaded page',
  async (kind) => {
    const codes = ['10000', '0002', '9999', '0003', '20000', '0001', '0004']
    if (kind === 'drivers')
      serverDrivers = codes.map((code, index) => ({
        ...drivers[0],
        id: `server-${index}`,
        code: `В-${code}`,
        lastName: String.fromCharCode(65 + index),
      }))
    else
      serverVehicles = codes.map((code, index) => ({
        ...vehicles[0],
        id: `server-${index}`,
        code: `ТС-${code}`,
        registrationNumber: `TEST-${index}`,
      }))
    renderPage(`/directories?directory=${kind}`)
    const prefix = kind === 'drivers' ? 'В' : 'ТС'
    await screen.findByText(`${prefix}-10000`)
    const order = () =>
      Array.from(screen.getByRole('table').querySelectorAll('tbody tr')).map(
        (row) => row.querySelector('td')!.textContent,
      )
    expect(order()).toEqual(
      codes.slice(0, 5).map((code) => `${prefix}-${code}`),
    )
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    await screen.findByText(`${prefix}-0001`)
    expect(order()).toEqual(codes.slice(5).map((code) => `${prefix}-${code}`))
    const requests = fetch.mock.calls
      .map(([input]) => new URL((input as Request).url))
      .filter((url) => url.pathname === `/api/${kind}`)
    expect(
      requests.some(
        (url) =>
          url.searchParams.get('page') === '2' &&
          url.searchParams.get('limit') === '5',
      ),
    ).toBe(true)
    expect(
      requests.every((url) =>
        ['1', '5'].includes(url.searchParams.get('limit')!),
      ),
    ).toBe(true)
  },
)

it.each(['drivers', 'vehicles'] as const)(
  'reuses one %s snapshot for searches, pages, counts and writes, and refreshes on reentry',
  async (kind) => {
    const items = Array.from({ length: 105 }, (_, index) => ({
      ...(kind === 'drivers' ? drivers[0] : vehicles[0]),
      id: `server-${index}`,
      code: `${kind === 'drivers' ? 'В' : 'ТС'}-${String(index + 1).padStart(4, '0')}`,
    }))
    if (kind === 'drivers') serverDrivers = items as typeof serverDrivers
    else serverVehicles = items as typeof serverVehicles
    const view = renderPage(`/directories?directory=${kind}`)
    await screen.findByText(kind === 'drivers' ? 'В-0001' : 'ТС-0001')
    fireEvent.click(
      screen.getAllByRole('menuitem', {
        name: 'Редактировать',
        hidden: true,
      })[0],
    )
    fireEvent.change(screen.getByLabelText('Статус'), {
      target: {
        value:
          'available' ===
          (kind === 'drivers' ? drivers[0].status : vehicles[0].status)
            ? 'unavailable'
            : 'available',
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(
          ([r]) =>
            new URL((r as Request).url).pathname === `/api/${kind}` &&
            new URL((r as Request).url).searchParams.get('limit') === '100',
        ),
      ).toHaveLength(2),
    )
    const calls = fetch.mock.calls.length
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
      { target: { value: kind === 'drivers' ? 'В-0105' : 'ТС-0105' } },
    )
    await screen.findByText(kind === 'drivers' ? 'В-0105' : 'ТС-0105')
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Поиск в справочнике' }),
      { target: { value: '' } },
    )
    await screen.findByText(kind === 'drivers' ? 'В-0001' : 'ТС-0001')
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    await screen.findByText(/Показано 6–10/)
    expect(fetch).toHaveBeenCalledTimes(calls)
    view.unmount()
    renderPage(`/directories?directory=${kind}`)
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(
          ([r]) =>
            new URL((r as Request).url).pathname === `/api/${kind}` &&
            new URL((r as Request).url).searchParams.get('limit') === '100',
        ),
      ).toHaveLength(4),
    )
  },
)

it.each(['drivers', 'vehicles'] as const)(
  'shows a new %s record on its sorted page and clears an excluding search',
  async (kind) => {
    if (kind === 'drivers')
      serverDrivers = Array.from({ length: 12 }, (_, i) => ({
        ...drivers[0],
        id: `d-${i}`,
        code: `В-${i + 1}`,
        lastName: 'Андреев',
      }))
    else
      serverVehicles = Array.from({ length: 12 }, (_, i) => ({
        ...vehicles[0],
        id: `v-${i}`,
        code: `ТС-${i + 1}`,
        registrationNumber: `AAA-${i}`,
      }))
    renderPage(`/directories?directory=${kind}&search=exclude`)
    await screen.findByText('По вашему запросу ничего не найдено')
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }))
    for (const [label, value] of kind === 'drivers'
      ? [
          ['Фамилия', 'Яковлев'],
          ['Имя', 'Иван'],
          ['Телефон', '1234567'],
        ]
      : [
          ['Госномер', 'ZZZ-123'],
          ['Тип транспорта', 'Van'],
          ['Максимальный вес, кг', '1'],
          ['Максимальный объём, м³', '1,5'],
        ])
      fireEvent.change(screen.getByLabelText(label), { target: { value } })
    fireEvent.change(screen.getByLabelText('Статус'), {
      target: { value: 'available' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    await screen.findByText(
      kind === 'drivers' ? 'В-LOCAL-0001' : 'ТС-LOCAL-0001',
    )
    expect(
      (
        screen.getByRole('searchbox', {
          name: 'Поиск в справочнике',
        }) as HTMLInputElement
      ).value,
    ).toBe('')
    expect(
      screen.getByRole('button', { name: '3' }).getAttribute('aria-current'),
    ).toBe('page')
    expect(screen.getByText(/из 13/)).toBeTruthy()
  },
)
