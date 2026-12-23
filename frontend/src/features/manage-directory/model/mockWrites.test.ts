import { beforeEach, expect, it } from 'vitest'

import {
  createMockDistributionCenter,
  readMockDistributionCenters,
  resetMockDistributionCenters,
  updateMockDistributionCenter,
} from '@/entities/distribution-center/api/mockSource'
import {
  createMockDriver,
  initializeMockDrivers,
  readMockDrivers,
  resetMockDrivers,
  updateMockDriver,
} from '@/entities/driver/api/mockSource'
import {
  createMockLogisticsPoint,
  readMockLogisticsPoints,
  resetMockLogisticsPoints,
  updateMockLogisticsPoint,
} from '@/entities/logistics-point/api/mockSource'
import {
  createMockVehicle,
  initializeMockVehicles,
  readMockVehicles,
  resetMockVehicles,
  updateMockVehicle,
} from '@/entities/vehicle/api/mockSource'

beforeEach(() => {
  resetMockDistributionCenters()
  resetMockLogisticsPoints()
  resetMockDrivers()
  resetMockVehicles()
})
it('preserves point coordinates and UUID/code on edit and creates absent coordinates as a null pair', () => {
  const center = readMockDistributionCenters({ page: 1, limit: 5 })!.items[0]
  expect(center.latitude).toBe(55.75)
  expect(
    updateMockDistributionCenter(center.id, {
      city: 'Тверь',
      status: 'unavailable',
    }),
  ).toMatchObject({
    id: center.id,
    code: center.code,
    latitude: 55.75,
    longitude: 37.61,
    city: 'Тверь',
  })
  const point = readMockLogisticsPoints({ page: 1, limit: 5 })!.items[0]
  expect(
    updateMockLogisticsPoint(point.id, { schedule: 'Приём после 12:00' }),
  ).toMatchObject({
    code: point.code,
    latitude: 55.75,
    longitude: 37.61,
    schedule: 'Приём после 12:00',
  })
  expect(
    createMockDistributionCenter({
      name: 'Новый',
      city: 'Москва',
      address: 'Адрес',
      status: 'available',
    }),
  ).toMatchObject({ code: 'РЦ-0009', latitude: null, longitude: null })
  expect(
    createMockLogisticsPoint({
      name: 'Новая',
      city: 'Москва',
      address: 'Адрес',
      schedule: '',
      status: 'unavailable',
    }),
  ).toMatchObject({ code: 'ЛТ-0009', latitude: null, longitude: null })
})
it('generates independent immutable temporary codes outside the server namespace', () => {
  const original = {
    id: crypto.randomUUID(),
    code: 'В-9999',
    firstName: 'Иван',
    lastName: 'Тестовый',
    middleName: null,
    phone: '123',
    status: 'available' as const,
  }
  initializeMockDrivers([original])
  initializeMockVehicles([])
  const driver = createMockDriver({
    firstName: 'Новый',
    lastName: 'Водитель',
    middleName: null,
    phone: '123',
    status: 'unavailable',
  })
  const vehicle = createMockVehicle({
    registrationNumber: 'TEST',
    type: 'Van',
    maxWeightKg: 1,
    maxVolumeM3: 1.5,
    status: 'available',
  })
  expect(driver.code).toBe('В-LOCAL-0001')
  expect(vehicle.code).toBe('ТС-LOCAL-0001')
  expect(driver.id).toMatch(/^[a-f0-9-]{36}$/)
  const changes = { phone: '456', code: 'FORGED', id: 'FORGED' }
  expect(updateMockDriver(original.id, changes)).toMatchObject({
    id: original.id,
    code: original.code,
    phone: '456',
  })
  expect(original.phone).toBe('123')
  expect(
    updateMockVehicle(vehicle.id, { type: 'Other', code: 'FORGED' } as {
      type: string
    }),
  ).toMatchObject({ id: vehicle.id, code: vehicle.code, type: 'Other' })
  expect(updateMockDriver('missing', {})).toBeUndefined()
})

it.each([
  {
    prefix: 'РЦ',
    reset: resetMockDistributionCenters,
    read: readMockDistributionCenters,
    rename: (id: string, name: string) =>
      updateMockDistributionCenter(id, { name }),
    add: () =>
      createMockDistributionCenter({
        name: 'А новый центр',
        city: 'Москва',
        address: 'Адрес',
        status: 'available',
      }),
  },
  {
    prefix: 'ЛТ',
    reset: resetMockLogisticsPoints,
    read: readMockLogisticsPoints,
    rename: (id: string, name: string) =>
      updateMockLogisticsPoint(id, { name }),
    add: () =>
      createMockLogisticsPoint({
        name: 'А новая точка',
        city: 'Москва',
        address: 'Адрес',
        schedule: '09:00–18:00',
        status: 'available',
      }),
  },
])(
  'sorts $prefix numerically before pagination, keeps renamed positions and appends the next code',
  ({ prefix, reset, read, rename, add }) => {
    reset(
      ['10000', '0009', '9999', '0002'].map((suffix, index) => ({
        id: `item-${index}`,
        code: `${prefix}-${suffix}`,
        name: `Название ${3 - index}`,
        city: 'Москва',
        address: 'Адрес',
        schedule: '09:00–18:00',
        status: 'available' as const,
      })),
    )
    const first = read({ page: 1, limit: 2 })!
    expect(first.items.map((item) => item.code)).toEqual([
      `${prefix}-0002`,
      `${prefix}-0009`,
    ])
    expect(read({ page: 2, limit: 2 })!.items.map((item) => item.code)).toEqual(
      [`${prefix}-9999`, `${prefix}-10000`],
    )
    rename(first.items[0].id, 'Я последний по алфавиту')
    expect(read({ page: 1, limit: 2 })!.items.map((item) => item.code)).toEqual(
      first.items.map((item) => item.code),
    )
    expect(
      read({ page: 1, limit: 2, search: 'Я последний' })!.items.map(
        (item) => item.code,
      ),
    ).toEqual([`${prefix}-0002`])
    expect(read({ page: 1, limit: 2, search: `${prefix}-9999` })!.total).toBe(1)
    expect(add().code).toBe(`${prefix}-10001`)
    expect(read({ page: 3, limit: 2 })!.items.map((item) => item.code)).toEqual(
      [`${prefix}-10001`],
    )
  },
)

it('keeps local codes and field patches when server codes and other fields change', () => {
  const driver = {
    id: 'server-driver',
    code: 'В-0001',
    firstName: 'Иван',
    lastName: 'Before',
    middleName: null,
    phone: '1234567',
    status: 'available' as const,
  }
  const vehicle = {
    id: 'server-vehicle',
    code: 'ТС-0001',
    registrationNumber: 'TEST-1',
    type: 'Van',
    maxWeightKg: 1,
    maxVolumeM3: 1,
    status: 'available' as const,
  }
  initializeMockDrivers([driver])
  initializeMockVehicles([vehicle])
  const localDriver = createMockDriver({ ...driver, lastName: 'Local' })
  const localVehicle = createMockVehicle({
    ...vehicle,
    registrationNumber: 'LOCAL-1',
  })
  updateMockDriver(driver.id, { phone: '7654321' })
  updateMockVehicle(vehicle.id, { type: 'Local type' })
  initializeMockDrivers([
    { ...driver, lastName: 'Server updated' },
    { ...driver, id: 'server-next', code: 'В-0002' },
  ])
  initializeMockVehicles([
    { ...vehicle, maxWeightKg: 999 },
    { ...vehicle, id: 'server-next', code: 'ТС-0002' },
  ])
  const ds = readMockDrivers({ page: 1, limit: 100 })!.items
  const vs = readMockVehicles({ page: 1, limit: 100 })!.items
  expect(new Set(ds.map((x) => x.code)).size).toBe(3)
  expect(new Set(vs.map((x) => x.code)).size).toBe(3)
  expect(ds.find((x) => x.id === driver.id)).toMatchObject({
    lastName: 'Server updated',
    phone: '7654321',
  })
  expect(vs.find((x) => x.id === vehicle.id)).toMatchObject({
    maxWeightKg: 999,
    type: 'Local type',
  })
  expect(
    readMockDrivers({ page: 1, limit: 5, search: localDriver.code })!.items.map(
      (x) => x.id,
    ),
  ).toEqual([localDriver.id])
  expect(
    readMockVehicles({
      page: 1,
      limit: 5,
      search: localVehicle.code,
    })!.items.map((x) => x.id),
  ).toEqual([localVehicle.id])
  expect(createMockDriver(driver).code).toBe('В-LOCAL-0002')
  expect(createMockVehicle(vehicle).code).toBe('ТС-LOCAL-0002')
})

it('drops edited server rows absent from a successful snapshot and retains local creations', () => {
  const driver = {
    id: 'gone',
    code: 'В-0001',
    firstName: 'Иван',
    lastName: 'Иванов',
    middleName: null,
    phone: '1234567',
    status: 'available' as const,
  }
  const vehicle = {
    id: 'gone',
    code: 'ТС-0001',
    registrationNumber: 'TEST-0001',
    type: 'Фургон',
    maxWeightKg: 1,
    maxVolumeM3: 1,
    status: 'available' as const,
  }
  initializeMockDrivers([driver])
  initializeMockVehicles([vehicle])
  updateMockDriver(driver.id, { phone: '7654321' })
  updateMockVehicle(vehicle.id, { type: 'Van' })
  const localDriver = createMockDriver(driver)
  const localVehicle = createMockVehicle(vehicle)
  initializeMockDrivers([])
  initializeMockVehicles([])
  expect(readMockDrivers({ page: 1, limit: 5 })).toMatchObject({
    total: 1,
    items: [localDriver],
  })
  expect(readMockVehicles({ page: 1, limit: 5 })).toMatchObject({
    total: 1,
    items: [localVehicle],
  })
})

it('matches vehicle fields separately and driver fields with SQL concat_ws null semantics', () => {
  initializeMockVehicles([
    {
      id: 'v',
      code: 'ТС-0001',
      registrationNumber: 'TEST-0001',
      type: 'Фургон',
      maxWeightKg: 1,
      maxVolumeM3: 1,
      status: 'available',
    },
  ])
  const vehicles = (search: string) =>
    readMockVehicles({ page: 1, limit: 5, search })!.total
  expect(vehicles('TEST-0001 Фургон')).toBe(0)
  expect(vehicles('тест')).toBe(0)
  expect(vehicles(' test-0001 ')).toBe(1)
  expect(vehicles('фургон')).toBe(1)
  expect(vehicles('ТС-0001 TEST')).toBe(0)
  expect(vehicles('')).toBe(1)
  initializeMockDrivers([
    {
      id: 'd',
      code: 'В-0001',
      lastName: 'Иванов',
      firstName: 'Иван',
      middleName: null,
      phone: '1234567',
      status: 'available',
    },
  ])
  const drivers = (search: string) =>
    readMockDrivers({ page: 1, limit: 5, search })!.total
  expect(drivers('Иванов Иван')).toBe(1)
  expect(drivers('Иван 1234567')).toBe(1)
  expect(drivers('Иван  1234567')).toBe(0)
  expect(drivers('%')).toBe(0)
})
