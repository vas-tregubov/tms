import type {
  DistributionCenter,
  DistributionCenterInput,
  DistributionCenterWrite,
} from '@/entities/distribution-center'

import {
  changedFields,
  type FormField,
  selectedStatus,
  validateRequiredFields,
} from './formHelpers'

export type DistributionCenterValues = {
  name: string
  city: string
  address: string
  status: string
}
export const DISTRIBUTION_CENTER_FIELDS: readonly FormField<DistributionCenterValues>[] =
  [
    { name: 'name', label: 'Название РЦ', required: true },
    { name: 'city', label: 'Город', required: true },
    { name: 'address', label: 'Адрес', required: true },
  ]
export const initialDistributionCenterValues = (
  record?: DistributionCenter,
): DistributionCenterValues => ({
  name: record?.name ?? '',
  city: record?.city ?? '',
  address: record?.address ?? '',
  status: record?.status ?? '',
})
export const validateDistributionCenter = (
  values: DistributionCenterValues,
) => {
  const errors = validateRequiredFields(values, DISTRIBUTION_CENTER_FIELDS)
  return errors
}
const toDistributionCenterInput = (
  values: DistributionCenterValues,
): DistributionCenterInput => ({
  name: values.name.trim(),
  city: values.city.trim(),
  address: values.address.trim(),
  status: selectedStatus(values.status),
})

export const distributionCenterRequest = (
  values: DistributionCenterValues,
  record?: DistributionCenter,
): DistributionCenterWrite => {
  const input = toDistributionCenterInput(values)
  return record
    ? {
        id: record.id,
        changes: changedFields(
          input,
          toDistributionCenterInput(initialDistributionCenterValues(record)),
        ),
      }
    : { input }
}
