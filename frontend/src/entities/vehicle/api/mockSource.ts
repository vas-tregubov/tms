import type { Page } from '@/shared/api'

import type { Vehicle } from '../model/types'
import type { VehicleInput } from './types'

// Temporary, tab-memory-only mocks for endpoints not yet implemented. Never persisted to the backend.
let records: Vehicle[] | undefined
let created: Vehicle[] = []
const edits = new Map<string, Partial<VehicleInput>>()
let sequence = 0
export const hasMockVehicleWrites = () => created.length > 0 || edits.size > 0
export const initializeMockVehicles = (items: Vehicle[]) => {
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
export const readMockVehicles = (params: {
  page: number
  limit: number
  search?: string
}): Page<Vehicle> | undefined => {
  if (!records) return undefined
  const search = params.search?.trim().toLocaleLowerCase('ru') ?? ''
  const filtered = records
    .filter((row) =>
      [row.code, row.registrationNumber, row.type]
        .join(' ')
        .toLocaleLowerCase('ru')
        .includes(search),
    )
    .sort(
      (a, b) =>
        a.registrationNumber.localeCompare(b.registrationNumber, 'ru') ||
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
export const createMockVehicle = (input: VehicleInput): Vehicle => {
  if (!records) throw new Error('Directory has not been loaded')
  sequence += 1
  const record: Vehicle = {
    id: crypto.randomUUID(),
    code: 'ТС-LOCAL-' + String(sequence).padStart(4, '0'),
    registrationNumber: input.registrationNumber,
    type: input.type,
    maxWeightKg: input.maxWeightKg,
    maxVolumeM3: input.maxVolumeM3,
    status: input.status,
  }
  created = [...created, record]
  records = [...records, record]
  return record
}
export const updateMockVehicle = (
  id: string,
  changes: Partial<VehicleInput>,
): Vehicle | undefined => {
  const current = records?.find((item) => item.id === id)
  if (!current) return undefined
  const patch: Partial<VehicleInput> = {
    ...(changes.registrationNumber !== undefined
      ? { registrationNumber: changes.registrationNumber }
      : {}),
    ...(changes.type !== undefined ? { type: changes.type } : {}),
    ...(changes.maxWeightKg !== undefined
      ? { maxWeightKg: changes.maxWeightKg }
      : {}),
    ...(changes.maxVolumeM3 !== undefined
      ? { maxVolumeM3: changes.maxVolumeM3 }
      : {}),
    ...(changes.status !== undefined ? { status: changes.status } : {}),
  }
  const updated: Vehicle = { ...current, ...patch }
  if (created.some((item) => item.id === id))
    created = created.map((item) => (item.id === id ? updated : item))
  else edits.set(id, { ...edits.get(id), ...patch })
  records = records!.map((item) => (item.id === id ? updated : item))
  return updated
}
// Internal test boundary; not exported by the entity public API.
export const resetMockVehicles = () => {
  records = undefined
  created = []
  edits.clear()
  sequence = 0
}

export const getVehiclePage = (id: string, limit: number) => {
  const items =
    readMockVehicles({ page: 1, limit: Number.MAX_SAFE_INTEGER })?.items ?? []
  return Math.max(
    1,
    Math.floor(items.findIndex((item) => item.id === id) / limit) + 1,
  )
}
