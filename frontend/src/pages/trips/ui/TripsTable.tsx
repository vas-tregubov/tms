import { Link, useLocation, useNavigate } from 'react-router'

import { formatDriverName } from '@/entities/driver'
import { getTripStatusOption, type TripSummary } from '@/entities/trip'

import ActionMenu, { ActionMenuItem } from '@/shared/ui/action-menu'
import StatusBadge from '@/shared/ui/status-badge'
import Table, { TableCell, TableRow } from '@/shared/ui/table'

type TripsTableProps = { trips: TripSummary[] }
const TripsTable = ({ trips }: TripsTableProps) => {
  const { search } = useLocation()
  const navigate = useNavigate()
  return (
    <Table aria-label="Рейсы" className="min-w-[1024px] table-fixed">
      <colgroup>
        <col className="w-36" />
        <col className="w-32" />
        <col className="w-28" />
        <col />
        <col className="w-36" />
        <col className="w-32" />
        <col className="w-32" />
        <col className="w-28" />
      </colgroup>
      <thead>
        <TableRow>
          {[
            '№ рейса',
            'Дата начала',
            'Маршрутов',
            'Водитель',
            'ТС',
            'Время',
            'Статус',
            'Действия',
          ].map((label) => (
            <TableCell key={label} header>
              {label}
            </TableCell>
          ))}
        </TableRow>
      </thead>
      <tbody>
        {trips.map((trip) => {
          const status = getTripStatusOption(trip.status)
          const url = `/trips/${encodeURIComponent(trip.id)}`
          return (
            <TableRow key={trip.id}>
              <TableCell>
                <Link
                  to={url}
                  state={{ tripsSearch: search }}
                  className="rounded-control hover:underline focus-visible:outline-1 focus-visible:outline-primary"
                >
                  {trip.number}
                </Link>
              </TableCell>
              {[
                trip.date.split('-').reverse().join('.'),
                trip.routeCount,
                trip.driver ? formatDriverName(trip.driver) : '—',
                trip.vehicle?.registrationNumber ?? '—',
              ].map((value, index) => (
                <TableCell key={index}>
                  <span className="block truncate" title={String(value)}>
                    {value}
                  </span>
                </TableCell>
              ))}
              <TableCell>
                <span
                  title={`${trip.date.split('-').reverse().join('.')} ${trip.startTime}–${trip.endDate.split('-').reverse().join('.')} ${trip.endTime}`}
                >
                  {trip.startTime}–{trip.endTime}
                </span>
              </TableCell>
              <TableCell>
                {status ? (
                  <StatusBadge status={status.value}>
                    {status.label}
                  </StatusBadge>
                ) : (
                  trip.status
                )}
              </TableCell>
              <TableCell>
                <div className="flex justify-center">
                  <ActionMenu label={`Действия рейса ${trip.number}`}>
                    <ActionMenuItem
                      onClick={() =>
                        navigate(url, { state: { tripsSearch: search } })
                      }
                    >
                      Посмотреть
                    </ActionMenuItem>
                    <ActionMenuItem disabled>Редактировать</ActionMenuItem>
                    <ActionMenuItem disabled destructive>
                      Удалить
                    </ActionMenuItem>
                  </ActionMenu>
                </div>
              </TableCell>
            </TableRow>
          )
        })}
      </tbody>
    </Table>
  )
}
export default TripsTable
