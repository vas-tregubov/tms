import type { Vehicle, VehicleInput, VehicleWrite } from '@/entities/vehicle'

import {
  changedFields,
  type FormField,
  selectedStatus,
  validateRequiredFields,
} from './formHelpers'

export type VehicleValues = {
  registrationNumber: string
  type: string
  maxWeightKg: string
  maxVolumeM3: string
  status: string
}
export const VEHICLE_FIELDS: readonly FormField<VehicleValues>[] = [
  { name: 'registrationNumber', label: 'Госномер', required: true },
  { name: 'type', label: 'Тип транспорта', required: true },
  {
    name: 'maxWeightKg',
    label: 'Максимальный вес, кг',
    required: true,
    numeric: true,
  },
  {
    name: 'maxVolumeM3',
    label: 'Максимальный объём, м³',
    required: true,
    numeric: true,
  },
]
export const initialVehicleValues = (record?: Vehicle): VehicleValues => ({
  registrationNumber: record?.registrationNumber ?? '',
  type: record?.type ?? '',
  maxWeightKg: record ? String(record.maxWeightKg) : '',
  maxVolumeM3: record ? String(record.maxVolumeM3) : '',
  status: record?.status ?? '',
})
export const validateVehicle = (values: VehicleValues) => {
  const errors = validateRequiredFields(values, VEHICLE_FIELDS)
  const registration = values.registrationNumber.trim()
  if (
    registration &&
    (!/^[\p{L}\p{Nd}](?:[\p{L}\p{M}\p{Nd} -]*[\p{L}\p{M}\p{Nd}])?$/u.test(
      registration,
    ) ||
      !/\p{Nd}/u.test(registration))
  ) {
    errors.registrationNumber =
      'Используйте буквы и цифры, пробелы или дефисы; нужна хотя бы одна цифра'
  }
  const weight = values.maxWeightKg.trim()
  const volume = values.maxVolumeM3.trim()
  const parsedVolume = Number(volume.replace(',', '.'))
  if (
    !/^\d+$/.test(weight) ||
    !Number.isSafeInteger(Number(weight)) ||
    Number(weight) <= 0
  ) {
    errors.maxWeightKg = 'Введите целое число больше нуля, например: 1500'
  }
  if (
    !/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(volume) ||
    !Number.isFinite(parsedVolume) ||
    parsedVolume <= 0
  ) {
    errors.maxVolumeM3 = 'Введите число больше нуля, например: 12,5'
  }
  return errors
}
const toVehicleInput = (values: VehicleValues): VehicleInput => ({
  registrationNumber: values.registrationNumber.trim(),
  type: values.type.trim(),
  maxWeightKg: Number(values.maxWeightKg),
  maxVolumeM3: Number(values.maxVolumeM3.trim().replace(',', '.')),
  status: selectedStatus(values.status),
})

export const vehicleRequest = (
  values: VehicleValues,
  record?: Vehicle,
): VehicleWrite => {
  const input = toVehicleInput(values)
  return record
    ? {
        id: record.id,
        changes: changedFields(
          input,
          toVehicleInput(initialVehicleValues(record)),
        ),
      }
    : { input }
}
