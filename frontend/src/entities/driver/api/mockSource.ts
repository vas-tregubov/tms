import type { Page } from '@/shared/api'

import type { Driver } from '../model/types'
import type { DriverInput } from './types'

// Temporary, tab-memory-only mocks for endpoints not yet implemented. Never persisted to the backend.
let records: Driver[] | undefined
let created: Driver[] = []
const edits = new Map<string, Partial<DriverInput>>()
let sequence = 0
export const hasMockDriverWrites = () => created.length > 0 || edits.size > 0
export const initializeMockDrivers = (items: Driver[]) => {
  // Refresh server records while retaining only explicitly edited fields and local additions.
  const ids = new Set(items.map((item) => item.id))
  const missingEdits = (records ?? []).filter(
    (item) => edits.has(item.id) && !ids.has(item.id),
  )
  records = [
    ...items.map((item) => ({ ...item, ...edits.get(item.id) })),
    ...missingEdits,
    ...created,
  ]
}
export const readMockDrivers = (params: {
  page: number
  limit: number
  search?: string
}): Page<Driver> | undefined => {
  if (!records) return undefined
  const search = params.search?.trim().toLocaleLowerCase('ru') ?? ''
  const filtered = records
    .filter((row) =>
      [row.code, row.lastName, row.firstName, row.middleName, row.phone]
        .join(' ')
        .toLocaleLowerCase('ru')
        .includes(search),
    )
    .sort(
      (a, b) =>
        a.lastName.localeCompare(b.lastName, 'ru') ||
        a.firstName.localeCompare(b.firstName, 'ru') ||
        (a.middleName ?? '').localeCompare(b.middleName ?? '', 'ru') ||
        a.id.localeCompare(b.id),
    )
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
export const createMockDriver = (input: DriverInput): Driver => {
  if (!records) throw new Error('Directory has not been loaded')
  sequence += 1
  const record: Driver = {
    id: crypto.randomUUID(),
    code: 'В-LOCAL-' + String(sequence).padStart(4, '0'),
    firstName: input.firstName,
    lastName: input.lastName,
    middleName: input.middleName,
    phone: input.phone,
    status: input.status,
  }
  created = [...created, record]
  records = [...records, record]
  return record
}
export const updateMockDriver = (
  id: string,
  changes: Partial<DriverInput>,
): Driver | undefined => {
  const current = records?.find((item) => item.id === id)
  if (!current) return undefined
  const patch: Partial<DriverInput> = {
    ...(changes.firstName !== undefined
      ? { firstName: changes.firstName }
      : {}),
    ...(changes.lastName !== undefined ? { lastName: changes.lastName } : {}),
    ...(changes.middleName !== undefined
      ? { middleName: changes.middleName }
      : {}),
    ...(changes.phone !== undefined ? { phone: changes.phone } : {}),
    ...(changes.status !== undefined ? { status: changes.status } : {}),
  }
  const updated: Driver = { ...current, ...patch }
  if (created.some((item) => item.id === id))
    created = created.map((item) => (item.id === id ? updated : item))
  else edits.set(id, { ...edits.get(id), ...patch })
  records = records!.map((item) => (item.id === id ? updated : item))
  return updated
}
// Internal test boundary; not exported by the entity public API.
export const resetMockDrivers = () => {
  records = undefined
  created = []
  edits.clear()
  sequence = 0
}

export const getDriverPage = (id: string, limit: number) => {
  const items =
    readMockDrivers({ page: 1, limit: Number.MAX_SAFE_INTEGER })?.items ?? []
  return Math.max(
    1,
    Math.floor(items.findIndex((item) => item.id === id) / limit) + 1,
  )
}
