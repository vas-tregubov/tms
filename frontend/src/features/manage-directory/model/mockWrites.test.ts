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
it('generates independent immutable identities, expands beyond 9999 and does not mutate real snapshots', () => {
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
  expect(driver.code).toBe('В-10000')
  expect(vehicle.code).toBe('ТС-0001')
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
