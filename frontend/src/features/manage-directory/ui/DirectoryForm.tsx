import { Fragment, useEffect, useId, useRef, useState } from 'react'

import Button from '@/shared/ui/button'
import Combobox from '@/shared/ui/combobox'
import Input from '@/shared/ui/input'
import Modal from '@/shared/ui/modal'
import Select from '@/shared/ui/select'

import {
  fieldChanged,
  type FormErrors,
  type FormField,
} from '../model/formHelpers'

type DirectoryFormProps<
  V extends Record<keyof V, string> & { status: string },
> = {
  initialValues: V
  fields: readonly FormField<V>[]
  validate: (values: V) => FormErrors<V>
  onSave: (values: V) => Promise<void>
  isEditing?: boolean
  code?: string
  isPoint?: boolean
  title: string
  vehicleTypes: string[]
  onClose: () => void
}

const DirectoryForm = <V extends Record<keyof V, string> & { status: string }>({
  initialValues,
  fields,
  validate,
  onSave,
  code,
  isEditing = false,
  isPoint = false,
  title,
  vehicleTypes,
  onClose,
}: DirectoryFormProps<V>) => {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState<FormErrors<V>>({})
  const [saveError, setSaveError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const formId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const saving = useRef(false)
  const focusErrors = useRef(false)
  useEffect(() => {
    if (focusErrors.current) {
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus()
      focusErrors.current = false
    }
  }, [errors])
  const validateValues = (next: V): FormErrors<V> =>
    Object.fromEntries(
      Object.entries(validate(next)).filter(
        ([name, error]) =>
          error &&
          (!isEditing ||
            fieldChanged(
              name,
              next[name as keyof V],
              initialValues[name as keyof V],
            )),
      ),
    ) as FormErrors<V>
  const change = (name: keyof V & string, value: string) => {
    setValues((previous) => ({ ...previous, [name]: value }))
    setErrors((previous) => ({
      ...previous,
      [name]: previous[name]
        ? validateValues({ ...values, [name]: value })[name]
        : undefined,
    }))
    setSaveError('')
  }
  const statusField = (
    <div className="sm:col-span-2">
      <Select
        label="Статус"
        value={values.status}
        required
        error={errors.status}
        onChange={(event) => change('status', event.target.value)}
      >
        <option value="" disabled>
          Выберите статус
        </option>
        <option value="available">Доступен</option>
        <option value="unavailable">Недоступен</option>
      </Select>
    </div>
  )
  return (
    <Modal
      isOpen
      title={title}
      size="form"
      onClose={() => {
        if (!saving.current) onClose()
      }}
      actions={
        <>
          <Button variant="secondary" disabled={isSaving} onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" form={formId} disabled={isSaving}>
            {isSaving ? 'Сохранение…' : 'Сохранить'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        noValidate
        onSubmit={async (event) => {
          event.preventDefault()
          if (saving.current) return
          const nextErrors = validateValues(values)
          focusErrors.current = true
          setErrors(nextErrors)
          if (Object.keys(nextErrors).length) return
          saving.current = true
          setIsSaving(true)
          try {
            await onSave(values)
            onClose()
          } catch (error) {
            setSaveError(
              'Не удалось сохранить запись. Проверьте данные и повторите попытку.',
            )
            if (
              typeof error === 'object' &&
              error !== null &&
              'details' in error &&
              Array.isArray(error.details)
            ) {
              const details: FormErrors<V> = {}
              for (const item of error.details)
                if (
                  typeof item === 'object' &&
                  item !== null &&
                  'field' in item &&
                  typeof item.field === 'string' &&
                  Object.hasOwn(values, item.field) &&
                  'message' in item &&
                  typeof item.message === 'string'
                )
                  details[item.field as keyof V & string] = item.message
              focusErrors.current = true
              setErrors(details)
            }
          } finally {
            saving.current = false
            setIsSaving(false)
          }
        }}
      >
        <p className="mb-4 text-xs leading-4 text-muted">
          {code ? `Код: ${code}` : 'Код присваивается автоматически.'}
        </p>
        <p className="mb-4 text-xs leading-4 text-muted">
          Временные операции: изменения хранятся только в этой вкладке и не
          сохраняются на сервере.
        </p>
        {saveError && (
          <p role="alert" className="mb-4 text-sm text-danger">
            {saveError}
          </p>
        )}
        {Object.values(errors).some(Boolean) && (
          <p role="alert" className="mb-4 text-xs text-danger">
            Проверьте заполнение полей
          </p>
        )}
        <fieldset
          disabled={isSaving}
          className="grid min-w-0 grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2"
        >
          {fields.map((field) => (
            <Fragment key={field.name}>
              <div
                className={
                  field.name === 'name'
                    ? 'sm:col-span-2 sm:w-[calc(50%-0.375rem)]'
                    : ['address', 'schedule'].includes(field.name)
                      ? 'sm:col-span-2'
                      : ''
                }
              >
                {field.name === 'type' ? (
                  <Combobox
                    label="Тип транспорта"
                    required
                    allowCustomValue
                    options={vehicleTypes.map((value) => ({
                      value,
                      label: value,
                    }))}
                    value={values[field.name]}
                    onChange={(value) => change(field.name, value)}
                    error={errors[field.name]}
                    helper="Выберите или введите тип транспорта"
                  />
                ) : (
                  <Input
                    label={field.label}
                    value={values[field.name]}
                    onChange={(event) => change(field.name, event.target.value)}
                    error={errors[field.name]}
                    required={field.required}
                    inputMode={field.numeric ? 'decimal' : undefined}
                    type={field.name === 'phone' ? 'tel' : 'text'}
                    helper={
                      field.name === 'schedule'
                        ? 'Когда точка может принимать транспорт; свободный текст'
                        : undefined
                    }
                  />
                )}
              </div>
              {isPoint && field.name === 'city' && <div>{statusField}</div>}
            </Fragment>
          ))}
          {!isPoint && statusField}
        </fieldset>
      </form>
    </Modal>
  )
}
export default DirectoryForm
