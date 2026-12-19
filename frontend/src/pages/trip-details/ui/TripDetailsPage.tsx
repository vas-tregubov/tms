import { skipToken } from '@reduxjs/toolkit/query'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'

import { formatDriverName, type Driver } from '@/entities/driver'
import { useGetAllAvailableRoutesQuery } from '@/entities/route'
import {
  getTripStatusOption,
  useGetTripReferencesQuery,
  useGetTripByIdQuery,
  useGetTripTimelineQuery,
  useUpdateTripMutation,
} from '@/entities/trip'
import type { Vehicle } from '@/entities/vehicle'
import { tripInstant } from '@/shared/lib/date-time'

import EditIcon from '@/shared/assets/icons/edit.svg?react'
import Breadcrumbs from '@/shared/ui/breadcrumbs'
import Button from '@/shared/ui/button'
import DateInput from '@/shared/ui/date-input'
import Input from '@/shared/ui/input'
import Loader from '@/shared/ui/loader'
import Modal from '@/shared/ui/modal'
import ResultIndicator from '@/shared/ui/result-indicator'
import Select from '@/shared/ui/select'
import StatusBadge from '@/shared/ui/status-badge'

import TripRoutes from './TripRoutes'
import TripHistory from './TripHistory'
import TripTimeline from './TripTimeline'

const TripDetailsPage = () => {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState<{
    date: string
    endDate: string
    startTime: string
    endTime: string
    driverId: string
    vehicleId: string
    routeIds: string[]
    comment: string
  } | null>(null)
  const [updateTrip, update] = useUpdateTripMutation()
  const { tripId } = useParams<{ tripId: string }>()
  const { state } = useLocation()
  const tripsSearch: unknown = state?.tripsSearch
  const tripsUrl = `/trips${typeof tripsSearch === 'string' && tripsSearch.startsWith('?') ? tripsSearch : ''}`
  const navigate = useNavigate()
  const query = useGetTripByIdQuery(tripId ?? skipToken)
  const trip = query.currentData
  const references = useGetTripReferencesQuery()
  const routeOptions = useGetAllAvailableRoutesQuery()
  const timeline = useGetTripTimelineQuery(trip?.id ?? skipToken)
  if (query.isLoading || (!trip && query.isFetching))
    return <Loader label="Загрузка рейса" />
  if ((!trip && query.isError) || !tripId) {
    const notFound =
      !tripId ||
      (query.error && 'status' in query.error && query.error.status === 404)
    return (
      <div className="flex flex-col items-start gap-3">
        <div role="alert">
          <h1 className="text-2xl leading-8 font-semibold">
            {notFound ? 'Рейс не найден' : 'Не удалось загрузить рейс'}
          </h1>
        </div>
        {notFound ? (
          <Button variant="secondary" onClick={() => navigate(tripsUrl)}>
            К рейсам
          </Button>
        ) : (
          <Button onClick={() => query.refetch()}>Попробовать ещё раз</Button>
        )}
      </div>
    )
  }
  if (!trip) return null
  const status = getTripStatusOption(trip.status)
  const information = [
    ['№ рейса', trip.number],
    ['Дата', trip.date.split('-').reverse().join('.')],
    [
      'Дата окончания',
      (trip.endDate ?? trip.date).split('-').reverse().join('.'),
    ],
    ['Время начала (UTC)', trip.startTime],
    ['Время окончания (UTC)', trip.endTime],
    ['Водитель', formatDriverName(trip.driver)],
    [
      'Транспортное средство',
      `${trip.vehicle.registrationNumber} · ${trip.vehicle.type}`,
    ],
    ['Комментарий / особые условия', trip.comment || '—'],
  ]
  return (
    <section
      aria-labelledby="trip-details-title"
      className="flex min-w-0 flex-col gap-5"
    >
      <div className="flex flex-col gap-3">
        <Breadcrumbs
          aria-label="Хлебные крошки"
          items={[
            { id: 'home', label: 'Главная', href: '/' },
            { id: 'trips', label: 'Рейсы', href: tripsUrl },
            { id: trip.id, label: trip.number },
          ]}
          renderLink={({ href, ...props }) => <Link {...props} to={href} />}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h1
                id="trip-details-title"
                className="text-2xl leading-8 font-semibold break-words"
              >
                Рейс {trip.number}
              </h1>
              {status ? (
                <StatusBadge status={status.value}>{status.label}</StatusBadge>
              ) : (
                <span className="text-sm">{trip.status}</span>
              )}
            </div>
            <p className="mt-1 text-sm leading-5 text-muted">
              {trip.date.split('-').reverse().join('.')} · Маршрутов:{' '}
              {trip.routes.length}
              {trip.routes.length
                ? ` · ${trip.routes[0].startPoint.name} → ${trip.routes.at(-1)!.endPoint.name}`
                : ''}
            </p>
          </div>
          <Button
            variant="secondary"
            disabled={
              trip.status === 'completed' || trip.status === 'intransit'
            }
            onClick={() => {
              setDraft({
                date: trip.date,
                endDate: trip.endDate,
                startTime: trip.startTime,
                endTime: trip.endTime,
                driverId: trip.driver.id,
                vehicleId: trip.vehicle.id,
                routeIds: trip.routes.map(({ id }) => id),
                comment: trip.comment ?? '',
              })
              update.reset()
              setIsEditing(true)
            }}
            icon={<EditIcon className="size-5 shrink-0" />}
          >
            Редактировать
          </Button>
        </div>
      </div>
      {query.isError && (
        <p role="alert">
          Не удалось обновить рейс.{' '}
          <Button onClick={() => query.refetch()}>Повторить</Button>
        </p>
      )}
      <div className="grid min-w-0 grid-cols-2 items-start gap-5">
        <section
          aria-labelledby="trip-info-title"
          className="min-w-0 self-stretch rounded-card border border-border bg-surface shadow-card"
        >
          <h2
            id="trip-info-title"
            className="p-4 text-base leading-6 font-semibold"
          >
            Общая информация
          </h2>
          <dl className="flex flex-col gap-3 px-4 pb-4 text-sm leading-5">
            {information.map(([label, value]) => (
              <div
                key={label}
                className="grid grid-cols-[minmax(0,190px)_minmax(0,1fr)] items-start gap-4"
              >
                <dt className="text-muted">{label}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <TripTimeline status={trip.status} query={timeline} />
      </div>
      <section
        aria-labelledby="trip-routes-title"
        className="min-w-0 rounded-card border border-border bg-surface p-4 shadow-card"
      >
        <h2
          id="trip-routes-title"
          className="mb-4 text-base leading-6 font-semibold"
        >
          Маршруты в рейсе
        </h2>
        <TripRoutes routes={trip.routes} />
      </section>
      <section
        aria-labelledby="trip-history-title"
        className="min-w-0 rounded-card border border-border bg-surface p-4 shadow-card"
      >
        <h2
          id="trip-history-title"
          className="mb-4 text-base leading-6 font-semibold"
        >
          История статусов
        </h2>
        <TripHistory query={timeline} />
      </section>
      <Modal
        isOpen={isEditing}
        title="Редактирование рейса"
        onClose={() => {
          if (!update.isLoading) setIsEditing(false)
        }}
        actions={
          <>
            <Button
              variant="secondary"
              disabled={update.isLoading}
              onClick={() => setIsEditing(false)}
            >
              Отмена
            </Button>
            <Button
              disabled={update.isLoading}
              onClick={() => {
                if (!draft) return
                let startsAt: string, endsAt: string
                try {
                  startsAt = tripInstant(draft.date, draft.startTime)
                  endsAt = tripInstant(draft.endDate, draft.endTime)
                } catch {
                  return
                }
                void updateTrip({
                  id: trip.id,
                  changes: {
                    startsAt,
                    endsAt,
                    driverId: draft.driverId,
                    vehicleId: draft.vehicleId,
                    routeIds: draft.routeIds,
                    comment: draft.comment || null,
                  },
                })
                  .unwrap()
                  .then(() => setIsEditing(false))
                  .catch(() => {
                    /* Preserve the draft for retry. */
                  })
              }}
            >
              {update.isLoading ? 'Сохранение…' : 'Сохранить изменения'}
            </Button>
          </>
        }
      >
        {draft && (
          <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto">
            <p className="text-sm text-muted">Время указано по UTC.</p>
            <div className="grid grid-cols-2 gap-3">
              <DateInput
                label="Дата начала"
                value={draft.date}
                disabled={update.isLoading}
                onChange={(event) =>
                  setDraft({ ...draft, date: event.target.value })
                }
              />
              <Input
                type="time"
                label="Время начала (UTC)"
                value={draft.startTime}
                disabled={update.isLoading}
                onChange={(event) =>
                  setDraft({ ...draft, startTime: event.target.value })
                }
              />
              <DateInput
                label="Дата окончания"
                value={draft.endDate}
                disabled={update.isLoading}
                onChange={(event) =>
                  setDraft({ ...draft, endDate: event.target.value })
                }
              />
              <Input
                type="time"
                label="Время окончания (UTC)"
                value={draft.endTime}
                disabled={update.isLoading}
                onChange={(event) =>
                  setDraft({ ...draft, endTime: event.target.value })
                }
              />
            </div>
            <Select
              label="Водитель"
              value={draft.driverId}
              disabled={update.isLoading || references.isLoading}
              onChange={(event) =>
                setDraft({ ...draft, driverId: event.target.value })
              }
            >
              {(references.data?.drivers ?? []).map((driver: Driver) => (
                <option key={driver.id} value={driver.id}>
                  {formatDriverName(driver)}
                </option>
              ))}
            </Select>
            <Select
              label="Автомобиль"
              value={draft.vehicleId}
              disabled={update.isLoading || references.isLoading}
              onChange={(event) =>
                setDraft({ ...draft, vehicleId: event.target.value })
              }
            >
              {(references.data?.vehicles ?? []).map((vehicle: Vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.registrationNumber} · {vehicle.type}
                </option>
              ))}
            </Select>
            <fieldset className="text-sm">
              <legend className="mb-2 font-medium">
                Маршруты в порядке выполнения
              </legend>
              {routeOptions.isLoading && <p>Загрузка маршрутов…</p>}
              {routeOptions.isError && !routeOptions.data && (
                <div
                  role="alert"
                  className="flex flex-col items-center justify-center gap-3 py-6 text-center"
                >
                  <ResultIndicator variant="error" />
                  <p>Не удалось загрузить доступные маршруты</p>
                  <Button
                    disabled={routeOptions.isFetching}
                    onClick={() => void routeOptions.refetch()}
                  >
                    {routeOptions.isFetching
                      ? 'Загрузка…'
                      : 'Повторить попытку'}
                  </Button>
                </div>
              )}
              <ol className="flex flex-col gap-2">
                {draft.routeIds.map((id, index) => {
                  const route = [
                    ...trip.routes,
                    ...(routeOptions.data ?? []),
                  ].find((item) => item.id === id)
                  return (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-2 rounded-control border border-border p-2"
                    >
                      <span>
                        {route
                          ? `${route.number} · ${route.startPoint.name} → ${route.endPoint.name}`
                          : id}
                      </span>
                      <span className="flex gap-1">
                        <Button
                          variant="secondary"
                          aria-label="Переместить выше"
                          disabled={index === 0 || update.isLoading}
                          onClick={() =>
                            setDraft({
                              ...draft,
                              routeIds: draft.routeIds.map(
                                (item, position, all) =>
                                  position === index
                                    ? all[index - 1]
                                    : position === index - 1
                                      ? all[index]
                                      : item,
                              ),
                            })
                          }
                        >
                          ↑
                        </Button>
                        <Button
                          variant="secondary"
                          aria-label="Переместить ниже"
                          disabled={
                            index === draft.routeIds.length - 1 ||
                            update.isLoading
                          }
                          onClick={() =>
                            setDraft({
                              ...draft,
                              routeIds: draft.routeIds.map(
                                (item, position, all) =>
                                  position === index
                                    ? all[index + 1]
                                    : position === index + 1
                                      ? all[index]
                                      : item,
                              ),
                            })
                          }
                        >
                          ↓
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={
                            draft.routeIds.length === 1 || update.isLoading
                          }
                          onClick={() =>
                            setDraft({
                              ...draft,
                              routeIds: draft.routeIds.filter(
                                (item) => item !== id,
                              ),
                            })
                          }
                        >
                          Убрать
                        </Button>
                      </span>
                    </li>
                  )
                })}
              </ol>
              <Select
                label="Добавить маршрут"
                defaultValue=""
                disabled={
                  update.isLoading ||
                  routeOptions.isLoading ||
                  (routeOptions.isError && !routeOptions.data)
                }
                onChange={(event) => {
                  const id = event.target.value
                  if (id && !draft.routeIds.includes(id))
                    setDraft({ ...draft, routeIds: [...draft.routeIds, id] })
                  event.target.value = ''
                }}
              >
                <option value="">Выберите созданный маршрут</option>
                {(routeOptions.data ?? [])
                  .filter((route) => !draft.routeIds.includes(route.id))
                  .map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.number} · {route.startPoint.name} →{' '}
                      {route.endPoint.name}
                    </option>
                  ))}
              </Select>
            </fieldset>
            <label htmlFor="edit-trip-comment" className="text-sm">
              Комментарий / особые условия
            </label>
            <textarea
              id="edit-trip-comment"
              value={draft.comment}
              disabled={update.isLoading}
              onChange={(event) =>
                setDraft({ ...draft, comment: event.target.value })
              }
              className="min-h-24 w-full rounded-control border border-border p-3 text-sm"
            />
          </div>
        )}
        {update.isError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            Не удалось сохранить рейс. Проверьте занятость ресурсов и
            доступность маршрутов, затем повторите попытку.
          </p>
        )}
      </Modal>
    </section>
  )
}
export default TripDetailsPage
