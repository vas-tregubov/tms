import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { DirectorySubmission } from '../model/form'
import DirectoryDialog from './DirectoryDialog'

const methods = ['showModal', 'close'] as const
const descriptors = methods.map((name) =>
  Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name),
)
beforeEach(() => {
  for (const name of methods)
    Object.defineProperty(HTMLDialogElement.prototype, name, {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = name === 'showModal'
      },
    })
})
afterEach(() => {
  cleanup()
  methods.forEach((name, index) => {
    const descriptor = descriptors[index]
    if (descriptor)
      Object.defineProperty(HTMLDialogElement.prototype, name, descriptor)
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name)
  })
  vi.restoreAllMocks()
})

it('validates, focuses the first error, reports failed saves and preserves inputs for retry', async () => {
  const onSave = vi
    .fn()
    .mockRejectedValueOnce({
      details: [{ field: 'phone', message: 'Проверьте телефон' }],
    })
    .mockResolvedValueOnce(undefined)
  const onClose = vi.fn()
  render(
    <DirectoryDialog
      kind="drivers"
      title="Добавить водителя"
      vehicleTypes={[]}
      onSave={onSave}
      onClose={onClose}
    />,
  )
  expect(document.querySelector('label')?.textContent).not.toContain('*')
  expect((screen.getByLabelText('Фамилия') as HTMLInputElement).required).toBe(
    true,
  )
  expect((screen.getByLabelText('Отчество') as HTMLInputElement).required).toBe(
    false,
  )
  expect((screen.getByLabelText('Статус') as HTMLSelectElement).required).toBe(
    true,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(onSave).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(screen.getByLabelText('Фамилия'))
  for (const [label, value] of [
    ['Фамилия', 'Тестовый'],
    ['Имя', 'Иван'],
    ['Телефон', '+44 20 1234 5678'],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.change(screen.getByLabelText('Статус'), {
    target: { value: 'unavailable' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('Проверьте телефон')
  expect((screen.getByLabelText('Имя') as HTMLInputElement).value).toBe('Иван')
  expect(onClose).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Телефон'), {
    target: { value: '+49 (30) 1234567' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  expect(onSave).toHaveBeenLastCalledWith({
    kind: 'drivers',
    request: {
      input: {
        lastName: 'Тестовый',
        firstName: 'Иван',
        middleName: null,
        phone: '+49 (30) 1234567',
        status: 'unavailable',
      },
    },
  })
})
it('preserves the code, omits coordinates and blocks duplicate submissions and closing while pending', async () => {
  let resolve!: () => void
  const onSave = vi.fn<(_submission: DirectorySubmission) => Promise<void>>(
    () =>
      new Promise<void>((r) => {
        resolve = r
      }),
  )
  const onClose = vi.fn()
  render(
    <DirectoryDialog
      kind="distribution-centers"
      title="Редактировать РЦ"
      record={{
        id: 'id',
        code: 'РЦ-0001',
        name: 'РЦ',
        city: 'Москва',
        address: 'Адрес',
        latitude: 55,
        longitude: 37,
        status: 'available',
      }}
      vehicleTypes={[]}
      onSave={onSave}
      onClose={onClose}
    />,
  )
  expect(
    screen.queryByLabelText(/latitude|longitude|широта|долгота/i),
  ).toBeNull()
  expect(screen.getByText('Код: РЦ-0001')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Город'), {
    target: { value: 'Тверь' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  fireEvent.submit(document.querySelector('form')!)
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true, bubbles: true }),
  )
  expect(onSave).toHaveBeenCalledOnce()
  expect(onClose).not.toHaveBeenCalled()
  resolve()
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  expect(onSave.mock.calls[0][0]).toEqual({
    kind: 'distribution-centers',
    request: { id: 'id', changes: { city: 'Тверь' } },
  })
})

it('closes an unchanged edit without issuing an empty update', async () => {
  const onSave = vi.fn(),
    onClose = vi.fn()
  render(
    <DirectoryDialog
      kind="drivers"
      title="Редактировать водителя"
      record={{
        id: 'driver',
        code: 'В-0001',
        firstName: 'Иван',
        lastName: 'Тестовый',
        middleName: null,
        phone: '1234567',
        status: 'available',
      }}
      vehicleTypes={[]}
      onSave={onSave}
      onClose={onClose}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  expect(onSave).not.toHaveBeenCalled()
})

it.each([
  ['Фамилия', '123', 'Тестовый'],
  ['Имя', '3123', 'Иван'],
  ['Отчество', '43124', ''],
  ['Телефон', 'авыа', '+44 20 1234 5678'],
])(
  'blocks saving invalid %s and clears its error after correction',
  async (label, invalid, corrected) => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <DirectoryDialog
        kind="drivers"
        title="Добавить водителя"
        vehicleTypes={[]}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    )
    for (const [name, value] of [
      ['Фамилия', 'Тестовый'],
      ['Имя', 'Иван'],
      ['Телефон', '+44 20 1234 5678'],
    ])
      fireEvent.change(screen.getByLabelText(name), { target: { value } })
    fireEvent.change(screen.getByLabelText('Статус'), {
      target: { value: 'available' },
    })
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: invalid },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBe(
      'true',
    )
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: invalid + '9' },
    })
    expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBe(
      'true',
    )
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: corrected },
    })
    expect(screen.getByLabelText(label).getAttribute('aria-invalid')).not.toBe(
      'true',
    )
    expect(
      screen.queryByText(
        label === 'Телефон'
          ? 'Введите телефон: 7–15 цифр, можно использовать +, пробелы, дефисы и скобки'
          : 'Используйте буквы, пробелы, дефисы и апострофы',
      ),
    ).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    if (label === 'Отчество')
      expect(onSave).toHaveBeenCalledWith({
        kind: 'drivers',
        request: { input: expect.objectContaining({ middleName: null }) },
      })
  },
)
it('blocks an invalid registration in the actual vehicle form and accepts the corrected value', async () => {
  const onSave = vi.fn().mockResolvedValue(undefined)
  render(
    <DirectoryDialog
      kind="vehicles"
      title="Добавить транспортное средство"
      vehicleTypes={[]}
      onSave={onSave}
      onClose={vi.fn()}
    />,
  )
  for (const [label, value] of [
    ['Госномер', 'ава'],
    ['Тип транспорта', 'Фургон'],
    ['Максимальный вес, кг', '1000'],
    ['Максимальный объём, м³', '12.5'],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.change(screen.getByLabelText('Статус'), {
    target: { value: 'available' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Госномер').getAttribute('aria-invalid')).toBe(
    'true',
  )
  fireEvent.change(screen.getByLabelText('Госномер'), {
    target: { value: 'AB-123-CD' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
})

it.each([
  [
    'Максимальный вес, кг',
    '',
    '1500',
    'Введите целое число больше нуля, например: 1500',
  ],
  [
    'Максимальный вес, кг',
    '-1',
    '1500',
    'Введите целое число больше нуля, например: 1500',
  ],
  [
    'Максимальный вес, кг',
    '0',
    '1500',
    'Введите целое число больше нуля, например: 1500',
  ],
  [
    'Максимальный вес, кг',
    '1.5',
    '1500',
    'Введите целое число больше нуля, например: 1500',
  ],
  [
    'Максимальный вес, кг',
    '1e3',
    '1500',
    'Введите целое число больше нуля, например: 1500',
  ],
  [
    'Максимальный объём, м³',
    '',
    '12,5',
    'Введите число больше нуля, например: 12,5',
  ],
  [
    'Максимальный объём, м³',
    '-1',
    '12,5',
    'Введите число больше нуля, например: 12,5',
  ],
  [
    'Максимальный объём, м³',
    '0',
    '12,5',
    'Введите число больше нуля, например: 12,5',
  ],
  [
    'Максимальный объём, м³',
    'NaN',
    '12,5',
    'Введите число больше нуля, например: 12,5',
  ],
  [
    'Максимальный объём, м³',
    'Infinity',
    '12,5',
    'Введите число больше нуля, например: 12,5',
  ],
  [
    'Максимальный объём, м³',
    '0x10',
    '12,5',
    'Введите число больше нуля, например: 12,5',
  ],
  [
    'Максимальный объём, м³',
    '1,2.3',
    '12,5',
    'Введите число больше нуля, например: 12,5',
  ],
])(
  'blocks saving invalid %s=%j and clears the error after correction',
  async (label, invalid, corrected, message) => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <DirectoryDialog
        kind="vehicles"
        title="Добавить транспортное средство"
        vehicleTypes={[]}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    )
    for (const [name, value] of [
      ['Госномер', 'TEST-123'],
      ['Тип транспорта', 'Фургон'],
      ['Максимальный вес, кг', '1500'],
      ['Максимальный объём, м³', '12.5'],
    ])
      fireEvent.change(screen.getByLabelText(name), { target: { value } })
    fireEvent.change(screen.getByLabelText('Статус'), {
      target: { value: 'available' },
    })
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: invalid },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText(message)).toBeTruthy()
    expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBe(
      'true',
    )
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: corrected },
    })
    expect(screen.queryByText(message)).toBeNull()
    expect(screen.getByLabelText(label).getAttribute('aria-invalid')).not.toBe(
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    expect(onSave).toHaveBeenCalledWith({
      kind: 'vehicles',
      request: {
        input: expect.objectContaining({
          maxWeightKg: 1500,
          maxVolumeM3: 12.5,
        }),
      },
    })
  },
)

it.each([
  {
    kind: 'drivers' as const,
    record: {
      id: 'legacy',
      code: 'В-0001',
      firstName: '3123',
      lastName: '123',
      middleName: '43124',
      phone: 'legacy',
      status: 'available' as const,
    },
  },
  {
    kind: 'vehicles' as const,
    record: {
      id: 'legacy',
      code: 'ТС-0001',
      registrationNumber: 'ава',
      type: 'Van',
      maxWeightKg: -1,
      maxVolumeM3: 0,
      status: 'available' as const,
    },
  },
  {
    kind: 'distribution-centers' as const,
    record: {
      id: 'legacy',
      code: 'РЦ-0001',
      name: 'Point',
      city: 'Москва',
      address: '\t',
      latitude: null,
      longitude: null,
      status: 'available' as const,
    },
  },
  {
    kind: 'logistics-points' as const,
    record: {
      id: 'legacy',
      code: 'ЛТ-0001',
      name: 'Point',
      city: 'Москва',
      address: '\t',
      schedule: '',
      latitude: null,
      longitude: null,
      status: 'available' as const,
    },
  },
])(
  'allows a status-only PATCH for $kind with unchanged legacy values',
  async (entry) => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <DirectoryDialog
        {...entry}
        title="Редактировать"
        vehicleTypes={[]}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    )
    fireEvent.change(screen.getByLabelText('Статус'), {
      target: { value: 'unavailable' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        kind: entry.kind,
        request: { id: 'legacy', changes: { status: 'unavailable' } },
      }),
    )
  },
)

it('validates edited legacy fields and clears errors when the original value is restored', async () => {
  const onSave = vi.fn().mockResolvedValue(undefined)
  render(
    <DirectoryDialog
      kind="drivers"
      record={{
        id: 'legacy',
        code: 'В-0001',
        firstName: '123',
        lastName: 'Name',
        middleName: null,
        phone: 'legacy',
        status: 'available',
      }}
      title="Редактировать"
      vehicleTypes={[]}
      onSave={onSave}
      onClose={vi.fn()}
    />,
  )
  fireEvent.change(screen.getByLabelText('Статус'), {
    target: { value: 'unavailable' },
  })
  fireEvent.change(screen.getByLabelText('Имя'), { target: { value: '456' } })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Имя').getAttribute('aria-invalid')).toBe('true')
  fireEvent.change(screen.getByLabelText('Имя'), { target: { value: '123' } })
  expect(screen.getByLabelText('Имя').getAttribute('aria-invalid')).not.toBe(
    'true',
  )
  expect(
    screen.queryByText('Используйте буквы, пробелы, дефисы и апострофы'),
  ).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith({
      kind: 'drivers',
      request: { id: 'legacy', changes: { status: 'unavailable' } },
    }),
  )
})

it('rejects a decimal comma in an edited weight even when it resembles the original integer', async () => {
  const onSave = vi.fn().mockResolvedValue(undefined)
  render(
    <DirectoryDialog
      kind="vehicles"
      record={{
        id: 'vehicle',
        code: 'ТС-0001',
        registrationNumber: 'TEST-1',
        type: 'Van',
        maxWeightKg: 1000,
        maxVolumeM3: 12.5,
        status: 'available',
      }}
      title="Редактировать"
      vehicleTypes={[]}
      onSave={onSave}
      onClose={vi.fn()}
    />,
  )
  fireEvent.change(screen.getByLabelText('Максимальный вес, кг'), {
    target: { value: '1000,0' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(onSave).not.toHaveBeenCalled()
  expect(
    screen.getByText('Введите целое число больше нуля, например: 1500'),
  ).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Максимальный вес, кг'), {
    target: { value: '1001' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith({
      kind: 'vehicles',
      request: { id: 'vehicle', changes: { maxWeightKg: 1001 } },
    }),
  )
})
