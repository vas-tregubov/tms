import type { Driver, DriverInput, DriverWrite } from '@/entities/driver'

import {
  changedFields,
  type FormField,
  selectedStatus,
  validateRequiredFields,
} from './formHelpers'

export type DriverValues = {
  firstName: string
  lastName: string
  middleName: string
  phone: string
  status: string
}
export const DRIVER_FIELDS: readonly FormField<DriverValues>[] = [
  { name: 'lastName', label: 'Фамилия', required: true },
  { name: 'firstName', label: 'Имя', required: true },
  { name: 'middleName', label: 'Отчество' },
  { name: 'phone', label: 'Телефон', required: true },
]
export const initialDriverValues = (record?: Driver): DriverValues => ({
  firstName: record?.firstName ?? '',
  lastName: record?.lastName ?? '',
  middleName: record?.middleName ?? '',
  phone: record?.phone ?? '',
  status: record?.status ?? '',
})
// Unicode letters and combining marks, with a single internal name separator.
const NAME_PATTERN =
  /^\p{L}[\p{L}\p{M}]*(?:[\p{Zs}'’\u2010\u2011-]\p{L}[\p{L}\p{M}]*)*$/u
const isPhoneNumber = (value: string) => {
  if (!/^\+?[0-9 ()-]+$/.test(value)) return false
  const digits = value.replace(/[^0-9]/g, '').length
  if (digits < 7 || digits > 15) return false
  let balance = 0
  for (const character of value) {
    if (character === '(') balance += 1
    if (character === ')' && --balance < 0) return false
  }
  return balance === 0
}
export const validateDriver = (values: DriverValues) => {
  const errors = validateRequiredFields(values, DRIVER_FIELDS)
  for (const name of ['lastName', 'firstName', 'middleName'] as const) {
    const value = values[name].trim()
    if (value && !NAME_PATTERN.test(value.replaceAll('ʼ', "'")))
      errors[name] = 'Используйте буквы, пробелы, дефисы и апострофы'
  }
  if (values.phone.trim() && !isPhoneNumber(values.phone.trim()))
    errors.phone =
      'Введите телефон: 7–15 цифр, можно использовать +, пробелы, дефисы и скобки'
  return errors
}
const toDriverInput = (values: DriverValues): DriverInput => ({
  firstName: values.firstName.trim(),
  lastName: values.lastName.trim(),
  middleName: values.middleName.trim() || null,
  phone: values.phone.trim(),
  status: selectedStatus(values.status),
})

export const driverRequest = (
  values: DriverValues,
  record?: Driver,
): DriverWrite => {
  const input = toDriverInput(values)
  return record
    ? {
        id: record.id,
        changes: changedFields(
          input,
          toDriverInput(initialDriverValues(record)),
        ),
      }
    : { input }
}
