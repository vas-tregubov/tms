import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { ROUTE_STATUS_OPTIONS, useGetRoutesQuery } from '@/entities/route'

import AddIcon from '@/shared/assets/icons/add.svg?react'
import ChevronLeftIcon from '@/shared/assets/icons/chevron-left.svg?react'
import ChevronRightIcon from '@/shared/assets/icons/chevron-right.svg?react'
import Breadcrumbs from '@/shared/ui/breadcrumbs'
import Button from '@/shared/ui/button'
import Loader from '@/shared/ui/loader'
import Pagination from '@/shared/ui/pagination'
import ResultIndicator from '@/shared/ui/result-indicator'

import RoutesFilters from './RoutesFilters'
import RoutesTable from './RoutesTable'

const PAGE_SIZE = 5

const RoutesPage = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('search') ?? ''
  const startDate = searchParams.get('startDate') ?? ''
  const endDate = searchParams.get('endDate') ?? ''
  const status = searchParams.get('status') ?? ''
  const requestedPage = Number(searchParams.get('page') ?? '1')
  const currentPage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const [dateRangeResetKey, setDateRangeResetKey] = useState(0)
  const filters = { search, startDate, endDate, status }
  const validDateRange = !startDate || !endDate || startDate <= endDate
  const {
    currentData: data,
    isFetching,
    isError,
    refetch,
  } = useGetRoutesQuery({
    page: currentPage,
    limit: PAGE_SIZE,
    search: search.trim() || undefined,
    dateFrom: validDateRange ? startDate || undefined : undefined,
    dateTo: validDateRange ? endDate || undefined : undefined,
    status: ROUTE_STATUS_OPTIONS.find((option) => option.value === status)
      ?.value,
  })
  const routes = data?.items ?? []
  const pageCount = Math.ceil((data?.total ?? 0) / PAGE_SIZE)
  const page = data?.page ?? currentPage
  const offset = (page - 1) * PAGE_SIZE
  const hasFilters = Boolean(search.trim() || startDate || endDate || status)

  const updateFilter = (
    name: 'search' | 'startDate' | 'endDate' | 'status',
    value: string,
  ) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value) next.set(name, value)
        else next.delete(name)
        next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  return (
    <section
      aria-labelledby="routes-title"
      className="flex min-w-0 flex-col gap-5"
    >
      <div className="flex flex-col gap-3">
        <Breadcrumbs
          aria-label="Хлебные крошки"
          items={[
            { id: 'home', label: 'Главная', href: '/' },
            { id: 'routes', label: 'Маршруты' },
          ]}
          renderLink={({ href, ...props }) => <Link {...props} to={href} />}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 id="routes-title" className="text-2xl leading-8 font-semibold">
              Маршруты
            </h1>
            <p className="mt-1 text-sm leading-5 text-muted">
              Реестр маршрутов и их текущее состояние
            </p>
          </div>
          <Button
            icon={<AddIcon className="size-5 shrink-0" />}
            onClick={() => navigate('/routes/new')}
          >
            Создать маршрут
          </Button>
        </div>
      </div>

      <RoutesFilters
        filters={filters}
        dateRangeResetKey={dateRangeResetKey}
        onSearchChange={(value) => updateFilter('search', value)}
        onStartDateChange={(value) => updateFilter('startDate', value)}
        onEndDateChange={(value) => updateFilter('endDate', value)}
        onStatusChange={(value) => updateFilter('status', value)}
        onReset={() => {
          setSearchParams(
            (previous) => {
              const next = new URLSearchParams(previous)
              for (const name of [
                'search',
                'startDate',
                'endDate',
                'status',
                'page',
              ])
                next.delete(name)
              return next
            },
            { replace: true },
          )
          // Remount only on reset to clear DateInput's internal validity messages.
          setDateRangeResetKey((key) => key + 1)
        }}
      />

      {isError && (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 py-10 text-center"
        >
          <ResultIndicator variant="error" />
          <p>Не удалось загрузить маршруты</p>
          <Button onClick={() => refetch()}>Повторить попытку</Button>
        </div>
      )}
      {!data && isFetching ? (
        <div className="flex justify-center py-10">
          <Loader label="Загрузка маршрутов" />
        </div>
      ) : !data ? null : routes.length === 0 ? (
        isError ? null : (
          <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <p role="status" className="text-sm text-muted">
              {page > 1
                ? 'На этой странице маршрутов нет.'
                : hasFilters
                  ? 'По выбранным условиям маршруты не найдены.'
                  : 'Маршрутов пока нет'}
            </p>
            {page > 1 && (
              <Button
                onClick={() =>
                  setSearchParams(
                    (previous) => {
                      const next = new URLSearchParams(previous)
                      next.delete('page')
                      return next
                    },
                    { replace: true },
                  )
                }
              >
                На первую страницу
              </Button>
            )}
          </div>
        )
      ) : (
        <>
          <RoutesTable routes={routes} />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs leading-4 text-muted">
              Показано {offset + 1}–{offset + routes.length} из {data.total}{' '}
              маршрутов
            </p>
            <Pagination
              aria-label="Страницы маршрутов"
              currentPage={page}
              pageCount={pageCount}
              onPageChange={(nextPage) =>
                setSearchParams(
                  (previous) => {
                    const next = new URLSearchParams(previous)
                    if (nextPage === 1) next.delete('page')
                    else next.set('page', String(nextPage))
                    return next
                  },
                  { replace: true },
                )
              }
              previousIcon={<ChevronLeftIcon className="size-5" />}
              nextIcon={<ChevronRightIcon className="size-5" />}
            />
          </div>
        </>
      )}
    </section>
  )
}

export default RoutesPage
