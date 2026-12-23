import type {
  LogisticsPoint,
  LogisticsPointInput,
  LogisticsPointWrite,
} from '@/entities/logistics-point'

import {
  changedFields,
  type FormField,
  selectedStatus,
  validateRequiredFields,
} from './formHelpers'

export type LogisticsPointValues = {
  name: string
  city: string
  address: string
  schedule: string
  status: string
}
export const LOGISTICS_POINT_FIELDS: readonly FormField<LogisticsPointValues>[] =
  [
    { name: 'name', label: 'Название логистической точки', required: true },
    { name: 'city', label: 'Город', required: true },
    { name: 'address', label: 'Адрес', required: true },
    { name: 'schedule', label: 'Время приёмки транспорта' },
  ]
export const initialLogisticsPointValues = (
  record?: LogisticsPoint,
): LogisticsPointValues => ({
  name: record?.name ?? '',
  city: record?.city ?? '',
  address: record?.address ?? '',
  schedule: record?.schedule ?? '',
  status: record?.status ?? '',
})
export const validateLogisticsPoint = (values: LogisticsPointValues) =>
  validateRequiredFields(values, LOGISTICS_POINT_FIELDS)
const toLogisticsPointInput = (
  values: LogisticsPointValues,
): LogisticsPointInput => ({
  name: values.name.trim(),
  city: values.city.trim(),
  address: values.address.trim(),
  schedule: values.schedule,
  status: selectedStatus(values.status),
})

export const logisticsPointRequest = (
  values: LogisticsPointValues,
  record?: LogisticsPoint,
): LogisticsPointWrite => {
  const input = toLogisticsPointInput(values)
  return record
    ? {
        id: record.id,
        changes: changedFields(
          input,
          toLogisticsPointInput(initialLogisticsPointValues(record)),
        ),
      }
    : { input }
}
