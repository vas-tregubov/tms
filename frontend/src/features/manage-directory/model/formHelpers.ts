export type FormField<V> = {
  name: keyof V & string
  label: string
  required?: boolean
  numeric?: boolean
}
export type FormErrors<V> = Partial<Record<keyof V & string, string>>

export const validateRequiredFields = <
  V extends Record<keyof V, string> & { status: string },
>(
  values: V,
  fields: readonly FormField<V>[],
): FormErrors<V> => {
  const errors: FormErrors<V> = {}
  for (const field of fields)
    if (field.required && !values[field.name].trim())
      errors[field.name] = 'Заполните поле'
  if (values.status !== 'available' && values.status !== 'unavailable')
    errors.status = 'Выберите статус'
  return errors
}
export const selectedStatus = (value: string): 'available' | 'unavailable' => {
  if (value !== 'available' && value !== 'unavailable')
    throw new Error('Status must be explicitly selected')
  return value
}
export const changedFields = <T extends object>(
  input: T,
  original: T,
): Partial<T> => {
  const changes: Partial<T> = {}
  for (const name of Object.keys(input) as (keyof T)[])
    if (input[name] !== original[name]) changes[name] = input[name]
  return changes
}

export const fieldChanged = (name: string, value: string, initial: string) => {
  const normalize = (text: string) => {
    if (name === 'maxWeightKg') return text.trim() ? Number(text) : ''
    if (name === 'maxVolumeM3')
      return text.trim() ? Number(text.trim().replace(',', '.')) : ''
    return name === 'schedule' || name === 'status' ? text : text.trim()
  }
  return !Object.is(normalize(value), normalize(initial))
}
