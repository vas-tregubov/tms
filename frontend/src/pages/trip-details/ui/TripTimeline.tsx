import {
  getTripStatusOption,
  getTripTimelineProgress,
  type TripStatus,
  type TripStatusRecord,
} from '@/entities/trip'

import Button from '@/shared/ui/button'
import Loader from '@/shared/ui/loader'
import Select from '@/shared/ui/select'
import StatusTimeline, { TimelineItem } from '@/shared/ui/status-timeline'

type TripTimelineProps = {
  status: TripStatus
  disabled: boolean
  isChanging: boolean
  error?: string
  onStatusChange: (status: TripStatus) => void
  query: {
    currentData?: TripStatusRecord[]
    isLoading: boolean
    isFetching: boolean
    isError: boolean
    refetch: () => unknown
  }
}
const TripTimeline = ({
  status,
  query,
  disabled,
  isChanging,
  error,
  onStatusChange,
}: TripTimelineProps) => {
  const current = getTripStatusOption(status)
  const next =
    status === 'assigned'
      ? getTripStatusOption('intransit')
      : status === 'intransit'
        ? getTripStatusOption('completed')
        : undefined
  return (
    <section
      aria-labelledby="trip-status-title"
      className="min-w-0 self-stretch rounded-card border border-border bg-surface shadow-card"
    >
      <h2
        id="trip-status-title"
        className="p-4 text-base leading-6 font-semibold"
      >
        Статус рейса
      </h2>
      <div className="flex flex-col gap-4 px-4 pb-4">
        {query.isLoading || (!query.currentData && query.isFetching) ? (
          <Loader label="Загрузка статусов рейса" />
        ) : query.isError ? (
          <div role="alert">
            Не удалось загрузить статусы рейса.{' '}
            <Button variant="secondary" onClick={() => query.refetch()}>
              Повторить загрузку статусов
            </Button>
          </div>
        ) : (
          <StatusTimeline>
            {getTripTimelineProgress(status, query.currentData ?? []).map(
              (item, index, items) => (
                <TimelineItem
                  key={item.status}
                  status={item.label}
                  dateTime={item.dateTime}
                  author={item.author}
                  state={item.state}
                  showConnector={index < items.length - 1}
                />
              ),
            )}
          </StatusTimeline>
        )}
        <Select
          label="Изменить статус"
          value={status}
          disabled={disabled || isChanging || !next}
          onChange={(event) => {
            if (
              !disabled &&
              !isChanging &&
              next &&
              event.target.value === next.value
            )
              onStatusChange(next.value)
          }}
          helper={
            isChanging
              ? 'Изменение статуса…'
              : status === 'completed'
                ? 'Рейс завершён. Изменение статуса недоступно.'
                : status === 'created'
                  ? 'Назначьте водителя и транспорт в форме редактирования.'
                  : undefined
          }
        >
          <option value={status}>{current?.label ?? status}</option>
          {next && <option value={next.value}>{next.label}</option>}
        </Select>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
export default TripTimeline
