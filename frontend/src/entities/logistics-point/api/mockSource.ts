import type { Page } from '@/shared/api'
import { compareNumberedCodes } from '@/shared/lib/compareNumberedCodes'

import type { LogisticsPoint } from '../model/types'
import type { LogisticsPointInput } from './types'

// Temporary, tab-memory-only mocks for endpoints not yet implemented. Never persisted to the backend.
const initialRecords: LogisticsPoint[] = [
  {
    id: '00000001-0000-4000-8000-000000000001',
    code: 'ЛТ-0001',
    name: 'Точка 1',
    city: 'Москва',
    address: 'Тестовая улица, 1',
    status: 'available',
    latitude: 55.75,
    longitude: 37.61,
    schedule: 'Приём транспорта: 08:00–20:00',
  },
  {
    id: '00000002-0000-4000-8000-000000000001',
    code: 'ЛТ-0002',
    name: 'Точка 2',
    city: 'Москва',
    address: 'Тестовая улица, 2',
    status: 'unavailable',
    latitude: null,
    longitude: null,
    schedule: 'Приём транспорта: 08:00–20:00',
  },
  {
    id: '00000003-0000-4000-8000-000000000001',
    code: 'ЛТ-0003',
    name: 'Точка 3',
    city: 'Москва',
    address: 'Тестовая улица, 3',
    status: 'available',
    latitude: null,
    longitude: null,
    schedule: 'Приём транспорта: 08:00–20:00',
  },
  {
    id: '00000004-0000-4000-8000-000000000001',
    code: 'ЛТ-0004',
    name: 'Точка 4',
    city: 'Москва',
    address: 'Тестовая улица, 4',
    status: 'available',
    latitude: null,
    longitude: null,
    schedule: 'Приём транспорта: 08:00–20:00',
  },
  {
    id: '00000005-0000-4000-8000-000000000001',
    code: 'ЛТ-0005',
    name: 'Точка 5',
    city: 'Москва',
    address: 'Тестовая улица, 5',
    status: 'available',
    latitude: null,
    longitude: null,
    schedule: 'Приём транспорта: 08:00–20:00',
  },
  {
    id: '00000006-0000-4000-8000-000000000001',
    code: 'ЛТ-0006',
    name: 'Точка 6',
    city: 'Москва',
    address: 'Тестовая улица, 6',
    status: 'available',
    latitude: null,
    longitude: null,
    schedule: 'Приём транспорта: 08:00–20:00',
  },
  {
    id: '00000007-0000-4000-8000-000000000001',
    code: 'ЛТ-0007',
    name: 'Точка 7',
    city: 'Москва',
    address: 'Тестовая улица, 7',
    status: 'available',
    latitude: null,
    longitude: null,
    schedule: 'Приём транспорта: 08:00–20:00',
  },
  {
    id: '00000008-0000-4000-8000-000000000001',
    code: 'ЛТ-0008',
    name: 'Точка 8',
    city: 'Москва',
    address: 'Тестовая улица, 8',
    status: 'available',
    latitude: null,
    longitude: null,
    schedule: 'Приём транспорта: 08:00–20:00',
  },
]
let records = initialRecords.map((item) => ({ ...item }))
let sequence = 0

export const readMockLogisticsPoints = (params: {
  page: number
  limit: number
  search?: string
}): Page<LogisticsPoint> | undefined => {
  if (!records) return undefined
  const search = params.search?.trim().toLocaleLowerCase('ru') ?? ''
  const filtered = records
    .filter((row) =>
      [row.code, row.name, row.city, row.address]
        .join(' ')
        .toLocaleLowerCase('ru')
        .includes(search),
    )
    .sort(compareNumberedCodes)
  return {
    items: filtered.slice(
      (params.page - 1) * params.limit,
      params.page * params.limit,
    ),
    total: filtered.length,
    page: params.page,
    limit: params.limit,
  }
}
export const createMockLogisticsPoint = (
  input: LogisticsPointInput,
): LogisticsPoint => {
  if (!records) throw new Error('Directory has not been loaded')
  sequence =
    records.reduce(
      (maximum, item) =>
        Math.max(maximum, Number(item.code.slice('ЛТ-'.length)) || 0),
      sequence,
    ) + 1
  const record: LogisticsPoint = {
    id: crypto.randomUUID(),
    code: 'ЛТ-' + String(sequence).padStart(4, '0'),
    name: input.name,
    city: input.city,
    address: input.address,
    schedule: input.schedule,
    status: input.status,
    latitude: null,
    longitude: null,
  }
  records = [...records, record]
  return record
}
export const updateMockLogisticsPoint = (
  id: string,
  changes: Partial<LogisticsPointInput>,
): LogisticsPoint | undefined => {
  const current = records?.find((item) => item.id === id)
  if (!current) return undefined
  const updated: LogisticsPoint = {
    ...current,
    ...(changes.name !== undefined ? { name: changes.name } : {}),
    ...(changes.city !== undefined ? { city: changes.city } : {}),
    ...(changes.address !== undefined ? { address: changes.address } : {}),
    ...(changes.schedule !== undefined ? { schedule: changes.schedule } : {}),
    ...(changes.status !== undefined ? { status: changes.status } : {}),
  }
  records = records!.map((item) => (item.id === id ? updated : item))
  return updated
}
// Internal test boundary; not exported by the entity public API.
export const resetMockLogisticsPoints = (
  items: LogisticsPoint[] = initialRecords,
) => {
  records = items.map((item) => ({ ...item }))
  sequence = 0
}

export const getLogisticsPointPage = (id: string, limit: number) => {
  const items =
    readMockLogisticsPoints({ page: 1, limit: Number.MAX_SAFE_INTEGER })
      ?.items ?? []
  return Math.max(
    1,
    Math.floor(items.findIndex((item) => item.id === id) / limit) + 1,
  )
}
