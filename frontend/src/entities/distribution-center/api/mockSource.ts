import type { Page } from '@/shared/api'
import { compareNumberedCodes } from '@/shared/lib/compareNumberedCodes'

import type { DistributionCenter } from '../model/types'
import type { DistributionCenterInput } from './types'

// Temporary, tab-memory-only mocks for endpoints not yet implemented. Never persisted to the backend.
const initialRecords: DistributionCenter[] = [
  {
    id: '00000001-0000-4000-8000-000000000001',
    code: 'РЦ-0001',
    name: 'РЦ 1',
    city: 'Москва',
    address: 'Тестовая улица, 1',
    status: 'available',
    latitude: 55.75,
    longitude: 37.61,
  },
  {
    id: '00000002-0000-4000-8000-000000000001',
    code: 'РЦ-0002',
    name: 'РЦ 2',
    city: 'Москва',
    address: 'Тестовая улица, 2',
    status: 'unavailable',
    latitude: null,
    longitude: null,
  },
  {
    id: '00000003-0000-4000-8000-000000000001',
    code: 'РЦ-0003',
    name: 'РЦ 3',
    city: 'Москва',
    address: 'Тестовая улица, 3',
    status: 'available',
    latitude: null,
    longitude: null,
  },
  {
    id: '00000004-0000-4000-8000-000000000001',
    code: 'РЦ-0004',
    name: 'РЦ 4',
    city: 'Москва',
    address: 'Тестовая улица, 4',
    status: 'available',
    latitude: null,
    longitude: null,
  },
  {
    id: '00000005-0000-4000-8000-000000000001',
    code: 'РЦ-0005',
    name: 'РЦ 5',
    city: 'Москва',
    address: 'Тестовая улица, 5',
    status: 'available',
    latitude: null,
    longitude: null,
  },
  {
    id: '00000006-0000-4000-8000-000000000001',
    code: 'РЦ-0006',
    name: 'РЦ 6',
    city: 'Москва',
    address: 'Тестовая улица, 6',
    status: 'available',
    latitude: null,
    longitude: null,
  },
  {
    id: '00000007-0000-4000-8000-000000000001',
    code: 'РЦ-0007',
    name: 'РЦ 7',
    city: 'Москва',
    address: 'Тестовая улица, 7',
    status: 'available',
    latitude: null,
    longitude: null,
  },
  {
    id: '00000008-0000-4000-8000-000000000001',
    code: 'РЦ-0008',
    name: 'РЦ 8',
    city: 'Москва',
    address: 'Тестовая улица, 8',
    status: 'available',
    latitude: null,
    longitude: null,
  },
]
let records = initialRecords.map((item) => ({ ...item }))
let sequence = 0

export const readMockDistributionCenters = (params: {
  page: number
  limit: number
  search?: string
}): Page<DistributionCenter> | undefined => {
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
export const createMockDistributionCenter = (
  input: DistributionCenterInput,
): DistributionCenter => {
  if (!records) throw new Error('Directory has not been loaded')
  sequence =
    records.reduce(
      (maximum, item) =>
        Math.max(maximum, Number(item.code.slice('РЦ-'.length)) || 0),
      sequence,
    ) + 1
  const record: DistributionCenter = {
    id: crypto.randomUUID(),
    code: 'РЦ-' + String(sequence).padStart(4, '0'),
    name: input.name,
    city: input.city,
    address: input.address,
    status: input.status,
    latitude: null,
    longitude: null,
  }
  records = [...records, record]
  return record
}
export const updateMockDistributionCenter = (
  id: string,
  changes: Partial<DistributionCenterInput>,
): DistributionCenter | undefined => {
  const current = records?.find((item) => item.id === id)
  if (!current) return undefined
  const updated: DistributionCenter = {
    ...current,
    ...(changes.name !== undefined ? { name: changes.name } : {}),
    ...(changes.city !== undefined ? { city: changes.city } : {}),
    ...(changes.address !== undefined ? { address: changes.address } : {}),
    ...(changes.status !== undefined ? { status: changes.status } : {}),
  }
  records = records!.map((item) => (item.id === id ? updated : item))
  return updated
}
// Internal test boundary; not exported by the entity public API.
export const resetMockDistributionCenters = (
  items: DistributionCenter[] = initialRecords,
) => {
  records = items.map((item) => ({ ...item }))
  sequence = 0
}

export const getDistributionCenterPage = (id: string, limit: number) => {
  const items =
    readMockDistributionCenters({ page: 1, limit: Number.MAX_SAFE_INTEGER })
      ?.items ?? []
  return Math.max(
    1,
    Math.floor(items.findIndex((item) => item.id === id) / limit) + 1,
  )
}
