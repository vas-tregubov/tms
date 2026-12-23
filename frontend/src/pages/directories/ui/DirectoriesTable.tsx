import {
  type DirectoryEntry,
  type DirectoryKind,
  type DirectoryRecord,
} from '@/features/manage-directory'

import { formatDriverName } from '@/entities/driver'

import EditIcon from '@/shared/assets/icons/edit.svg?react'
import ActionMenu, { ActionMenuItem } from '@/shared/ui/action-menu'
import StatusBadge from '@/shared/ui/status-badge'
import Table, { TableCell, TableRow } from '@/shared/ui/table'

type DirectoriesTableProps = {
  kind: DirectoryKind
  records: DirectoryRecord[]
  onEdit: (entry: DirectoryEntry) => void
}

const DirectoriesTable = ({ kind, records, onEdit }: DirectoriesTableProps) => {
  const headers =
    kind === 'drivers'
      ? ['Код', 'ФИО водителя', 'Телефон']
      : kind === 'vehicles'
        ? ['Код', 'Госномер', 'Тип', 'Макс. вес, кг', 'Макс. объём, м³']
        : ['Код', 'Название', 'Город', 'Адрес']
  return (
    <Table aria-label="Записи справочника">
      <thead>
        <TableRow>
          {[...headers, 'Статус', 'Действия'].map((label) => (
            <TableCell key={label} header>
              {label}
            </TableCell>
          ))}
        </TableRow>
      </thead>
      <tbody>
        {records.map((record) => (
          <TableRow key={record.id}>
            <TableCell>{record.code}</TableCell>
            {'firstName' in record ? (
              <>
                <TableCell>{formatDriverName(record, 'full')}</TableCell>
                <TableCell>{record.phone}</TableCell>
              </>
            ) : 'registrationNumber' in record ? (
              <>
                <TableCell>{record.registrationNumber}</TableCell>
                <TableCell>{record.type}</TableCell>
                <TableCell>{record.maxWeightKg}</TableCell>
                <TableCell>{record.maxVolumeM3}</TableCell>
              </>
            ) : (
              <>
                <TableCell>{record.name}</TableCell>
                <TableCell>{record.city}</TableCell>
                <TableCell className="max-w-80 truncate" title={record.address}>
                  {record.address}
                </TableCell>
              </>
            )}
            <TableCell>
              <StatusBadge status={record.status}>
                {record.status === 'available' ? 'Доступен' : 'Недоступен'}
              </StatusBadge>
            </TableCell>
            <TableCell>
              <ActionMenu label={`Действия: ${record.code}`}>
                <ActionMenuItem
                  icon={<EditIcon className="size-5" />}
                  onClick={() => {
                    if ('firstName' in record)
                      onEdit({ kind: 'drivers', record })
                    else if ('registrationNumber' in record)
                      onEdit({ kind: 'vehicles', record })
                    else if ('schedule' in record)
                      onEdit({ kind: 'logistics-points', record })
                    else onEdit({ kind: 'distribution-centers', record })
                  }}
                >
                  Редактировать
                </ActionMenuItem>
                <ActionMenuItem disabled destructive>
                  Удалить
                </ActionMenuItem>
              </ActionMenu>
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  )
}
export default DirectoriesTable
