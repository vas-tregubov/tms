import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import type {
  DirectoryKind,
  DirectoryRecord,
} from '@/features/manage-directory'

import DirectoriesTable from './DirectoriesTable'

const rows: { kind: DirectoryKind; record: DirectoryRecord }[] = [
  {
    kind: 'distribution-centers',
    record: {
      id: 'dc',
      code: 'РЦ-0001',
      name: 'РЦ',
      city: 'Москва',
      address: 'Адрес',
      status: 'available',
    },
  },
  {
    kind: 'logistics-points',
    record: {
      id: 'lp',
      code: 'ЛТ-0001',
      name: 'ЛТ',
      city: 'Москва',
      address: 'Адрес',
      schedule: '09:00–18:00',
      status: 'available',
    },
  },
  {
    kind: 'drivers',
    record: {
      id: 'driver',
      code: 'В-0001',
      firstName: 'Иван',
      lastName: 'Тестовый',
      phone: '123',
      status: 'available',
    },
  },
  {
    kind: 'vehicles',
    record: {
      id: 'vehicle',
      code: 'ТС-0001',
      registrationNumber: 'TEST-123',
      type: 'Van',
      maxWeightKg: 1000,
      maxVolumeM3: 12.5,
      status: 'available',
    },
  },
]
it.each(rows)(
  'keeps deletion unavailable in $kind without changing the table',
  ({ kind, record }) => {
    const onEdit = vi.fn()
    render(<DirectoriesTable kind={kind} records={[record]} onEdit={onEdit} />)
    const action = screen.getByRole('menuitem', {
      name: 'Удалить',
      hidden: true,
    })
    expect((action as HTMLButtonElement).disabled).toBe(true)
    expect(action.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(action)
    expect(onEdit).not.toHaveBeenCalled()
    expect(screen.getByText(record.code)).toBeTruthy()
    expect(screen.getAllByRole('row')).toHaveLength(2)
  },
)
