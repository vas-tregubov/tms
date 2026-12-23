import { expect, it } from 'vitest'

import {
  distributionCenterRequest,
  initialDistributionCenterValues,
  validateDistributionCenter,
} from './distributionCenterForm'
import {
  driverRequest,
  initialDriverValues,
  validateDriver,
} from './driverForm'
import {
  initialLogisticsPointValues,
  logisticsPointRequest,
  validateLogisticsPoint,
} from './logisticsPointForm'
import {
  initialVehicleValues,
  validateVehicle,
  vehicleRequest,
} from './vehicleForm'

it('requires explicit availability in each independent form model', () => {
  expect(initialDriverValues()).not.toHaveProperty('address')
  expect(initialDriverValues()).not.toHaveProperty('maxWeightKg')
  expect(initialVehicleValues()).not.toHaveProperty('phone')
  expect(validateDriver(initialDriverValues()).status).toBe('Выберите статус')
  expect(validateVehicle(initialVehicleValues()).status).toBe('Выберите статус')
  expect(
    validateDistributionCenter(initialDistributionCenterValues()).status,
  ).toBe('Выберите статус')
  expect(validateLogisticsPoint(initialLogisticsPointValues()).status).toBe(
    'Выберите статус',
  )
  expect(() => driverRequest(initialDriverValues())).toThrow()
})
it('keeps phone and type free text, supports fractional volume and enforces integer weight', () => {
  const values = {
    ...initialVehicleValues(),
    registrationNumber: ' CUSTOM-123 ',
    type: 'Произвольный тип',
    maxWeightKg: '1200',
    maxVolumeM3: '12.75',
    status: 'unavailable',
  }
  expect(validateVehicle(values)).toEqual({})
  expect(vehicleRequest(values)).toEqual({
    input: {
      registrationNumber: 'CUSTOM-123',
      type: 'Произвольный тип',
      maxWeightKg: 1200,
      maxVolumeM3: 12.75,
      status: 'unavailable',
    },
  })
  expect(
    validateVehicle({ ...values, maxWeightKg: '1.2', maxVolumeM3: 'Infinity' }),
  ).toMatchObject({
    maxWeightKg: expect.any(String),
    maxVolumeM3: 'Введите число больше нуля, например: 12,5',
  })
})
it('creates only writable fields and keeps schedule as acceptance text', () => {
  const centerValues = {
    ...initialDistributionCenterValues(),
    name: ' Name ',
    city: ' City ',
    address: ' Address ',
    status: 'available',
  }
  expect(distributionCenterRequest(centerValues)).toEqual({
    input: {
      name: 'Name',
      city: 'City',
      address: 'Address',
      status: 'available',
    },
  })
  const pointValues = {
    ...initialLogisticsPointValues(),
    ...centerValues,
    schedule: 'Транспорт принимается с 9 до 18',
  }
  expect(logisticsPointRequest(pointValues)).toMatchObject({
    input: { schedule: pointValues.schedule },
  })
  const driverValues = {
    ...initialDriverValues(),
    status: 'available',
    firstName: 'Иван',
    lastName: 'Тестовый',
    phone: '+44 20 1234 5678',
  }
  expect(driverRequest(driverValues)).toMatchObject({
    input: { middleName: null, phone: '+44 20 1234 5678' },
  })
  expect(validateDriver(driverValues)).toEqual({})
  expect(
    validateDistributionCenter({ ...centerValues, city: '   ' }),
  ).toHaveProperty('city')
})
it('updates only changed fields, preserves coordinates/code and explicitly clears patronymic', () => {
  const center = {
    id: 'center',
    code: 'РЦ-0001',
    name: 'РЦ',
    city: 'Москва',
    address: 'Адрес',
    latitude: 55,
    longitude: 37,
    status: 'available' as const,
  }
  expect(
    distributionCenterRequest(
      { ...initialDistributionCenterValues(center), city: 'Тверь' },
      center,
    ),
  ).toEqual({ id: 'center', changes: { city: 'Тверь' } })
  expect(
    distributionCenterRequest(initialDistributionCenterValues(center), center),
  ).toEqual({ id: 'center', changes: {} })
  const point = { ...center, schedule: '08:00–20:00' }
  expect(
    logisticsPointRequest(
      { ...initialLogisticsPointValues(point), schedule: '' },
      point,
    ),
  ).toEqual({ id: 'center', changes: { schedule: '' } })
  const driver = {
    id: 'driver',
    code: 'В-0001',
    firstName: 'Иван',
    lastName: 'Тестовый',
    middleName: 'Иванович',
    phone: '1234567',
    status: 'available' as const,
  }
  expect(
    driverRequest({ ...initialDriverValues(driver), middleName: '' }, driver),
  ).toEqual({ id: 'driver', changes: { middleName: null } })
  const vehicle = {
    id: 'vehicle',
    code: 'ТС-0001',
    registrationNumber: 'TEST-123',
    type: 'Van',
    maxWeightKg: 1000,
    maxVolumeM3: 12,
    status: 'available' as const,
  }
  expect(
    vehicleRequest(
      { ...initialVehicleValues(vehicle), maxVolumeM3: '12.50' },
      vehicle,
    ),
  ).toEqual({ id: 'vehicle', changes: { maxVolumeM3: 12.5 } })
})

it('does not normalize unrelated untouched fields into an update', () => {
  const record = {
    id: 'driver',
    code: 'В-0001',
    firstName: ' Иван ',
    lastName: ' Тестовый ',
    middleName: null,
    phone: '1234567',
    status: 'available' as const,
  }
  expect(
    driverRequest({ ...initialDriverValues(record), phone: '7654321' }, record),
  ).toEqual({ id: 'driver', changes: { phone: '7654321' } })
  expect(driverRequest(initialDriverValues(record), record)).toEqual({
    id: 'driver',
    changes: {},
  })
})

const validDriverValues = {
  ...initialDriverValues(),
  lastName: 'Тестовый',
  firstName: 'Иван',
  middleName: '',
  phone: '+44 20 1234 5678',
  status: 'available',
}
it.each([
  '123',
  'Иван1',
  'Имя!',
  '-Иван',
  'Иван-',
  'Анна--Мария',
  "O''Connor",
  'Иван😀',
  'ʼИван',
  'Иванʼ',
  'OʼʼConnor',
])('rejects invalid names: %s', (value) => {
  for (const field of ['lastName', 'firstName', 'middleName'] as const)
    expect(
      validateDriver({ ...validDriverValues, [field]: value }),
    ).toHaveProperty(field)
})
it.each([
  'Анна-Мария',
  "O'Connor",
  'O’Connor',
  'OʼConnor',
  'Mary Jane',
  'Jose\u0301',
  '李',
  'محمد',
  'Нұрлан',
  'Анна‐Мария',
  'Анна‑Мария',
])('accepts international names: %s', (value) => {
  expect(
    validateDriver({ ...validDriverValues, lastName: value, firstName: value }),
  ).toEqual({})
})
it.each([
  'авыа',
  '123',
  '1234567890123456',
  '+12ABC34567',
  '12+3456789',
  '+123(4567',
  '+123)4567(',
  'NaN',
  'Infinity',
])('rejects malformed phones: %s', (phone) => {
  expect(validateDriver({ ...validDriverValues, phone })).toHaveProperty(
    'phone',
  )
})
it.each([
  '+44 20 1234 5678',
  '202-555-0100',
  '(030) 1234567',
  '+7 (999) 123-45-67',
  '1234567',
])('accepts simple phone formatting: %s', (phone) => {
  expect(validateDriver({ ...validDriverValues, phone })).toEqual({})
})
it.each(['ава', 'TEST', '@@@', 'AB/123', '-A123', 'A123-', ''])(
  'rejects invalid registrations: %s',
  (registrationNumber) => {
    expect(
      validateVehicle({
        ...initialVehicleValues(),
        registrationNumber,
        type: 'Van',
        maxWeightKg: '1000',
        maxVolumeM3: '12.5',
        status: 'available',
      }),
    ).toHaveProperty('registrationNumber')
  },
)
it.each([
  'A123BC',
  'AB-123-CD',
  '12345',
  '津A12345',
  'ع123',
  'ΑΒ-123',
  'EXAMPLE-01',
])(
  'accepts registration without a national template: %s',
  (registrationNumber) => {
    expect(
      validateVehicle({
        ...initialVehicleValues(),
        registrationNumber,
        type: 'Van',
        maxWeightKg: '1000',
        maxVolumeM3: '12.5',
        status: 'available',
      }),
    ).toEqual({})
  },
)

const validVehicleValues = {
  ...initialVehicleValues(),
  registrationNumber: 'TEST-123',
  type: 'Van',
  maxWeightKg: '1500',
  maxVolumeM3: '12.5',
  status: 'available',
}
it.each([
  '',
  ' ',
  '0',
  '-0',
  '-1',
  '1.5',
  '1,5',
  '1.0',
  '+1',
  'abc',
  'NaN',
  'Infinity',
  '1e3',
  '0x10',
  '1 500',
  '1_500',
  '1500kg',
  '9007199254740992',
])(
  'rejects invalid weight %j with a dispatcher-friendly message',
  (maxWeightKg) => {
    expect(
      validateVehicle({ ...validVehicleValues, maxWeightKg }).maxWeightKg,
    ).toBe('Введите целое число больше нуля, например: 1500')
  },
)
it.each([
  '',
  ' ',
  '0',
  '0,0',
  '0.0',
  '-0.1',
  '-1',
  'NaN',
  'Infinity',
  '1e3',
  '0x10',
  'abc',
  '1,2.3',
  '1..2',
  '1,,2',
  '.',
  '12,',
  '12.',
  '1 234,5',
  '9'.repeat(400),
])(
  'rejects invalid volume %j with a dispatcher-friendly message',
  (maxVolumeM3) => {
    expect(
      validateVehicle({ ...validVehicleValues, maxVolumeM3 }).maxVolumeM3,
    ).toBe('Введите число больше нуля, например: 12,5')
  },
)
it.each([
  ['1', 1],
  ['12.5', 12.5],
  ['12,5', 12.5],
  ['.5', 0.5],
  [',5', 0.5],
  [' 12,5 ', 12.5],
  ['0012,50', 12.5],
  ['0.0001', 0.0001],
] as const)(
  'accepts and serializes decimal volume %s',
  (maxVolumeM3, expected) => {
    const values = { ...validVehicleValues, maxVolumeM3 }
    expect(validateVehicle(values)).toEqual({})
    expect(vehicleRequest(values)).toMatchObject({
      input: { maxWeightKg: 1500, maxVolumeM3: expected },
    })
  },
)
