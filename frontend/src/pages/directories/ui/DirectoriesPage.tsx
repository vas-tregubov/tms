import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import {
  DirectoryDialog,
  type DirectoryEntry,
  type DirectoryKind,
  type DirectorySubmission,
} from '@/features/manage-directory'

import AddIcon from '@/shared/assets/icons/add.svg?react'
import ChevronLeftIcon from '@/shared/assets/icons/chevron-left.svg?react'
import ChevronRightIcon from '@/shared/assets/icons/chevron-right.svg?react'
import Breadcrumbs from '@/shared/ui/breadcrumbs'
import Button from '@/shared/ui/button'
import DirectoryCard from '@/shared/ui/directory-card'
import Loader from '@/shared/ui/loader'
import Pagination from '@/shared/ui/pagination'
import ResultIndicator from '@/shared/ui/result-indicator'
import SearchInput from '@/shared/ui/search-input'

import { DIRECTORIES, DIRECTORY_PAGE_SIZE } from '../config'
import { useDirectoriesData } from '../model/useDirectoriesData'
import DirectoriesTable from './DirectoriesTable'

const DirectoriesPage = () => {
  const [params, setParams] = useSearchParams()
  const active =
    DIRECTORIES.find((item) => item.kind === params.get('directory')) ??
    DIRECTORIES[0]
  const kind: DirectoryKind = active.kind
  const search = params.get('search') ?? ''
  const requestedPage = Number(params.get('page') ?? 1)
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const {
    query,
    counts,
    save: saveRecord,
    vehicleTypes,
  } = useDirectoriesData(kind, page, search)
  const data = query.currentData
  const [editing, setEditing] = useState<DirectoryEntry | null>(null)
  const updateParams = (name: string, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value) next.set(name, value)
        else next.delete(name)
        if (name !== 'page') next.delete('page')
        if (name === 'directory') next.delete('search')
        return next
      },
      { replace: true },
    )
  const save = async (submission: DirectorySubmission) => {
    await saveRecord(submission)
    if ('input' in submission.request) {
      let nextPage = 1
      if (
        submission.kind === 'distribution-centers' ||
        submission.kind === 'logistics-points'
      ) {
        const result = await counts[submission.kind].refetch()
        const total =
          result.data?.total ?? (counts[submission.kind].data?.total ?? 0) + 1
        nextPage = Math.max(1, Math.ceil(total / DIRECTORY_PAGE_SIZE))
      }
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          next.delete('search')
          if (nextPage === 1) next.delete('page')
          else next.set('page', String(nextPage))
          return next
        },
        { replace: true },
      )
    }
  }
  return (
    <section
      aria-labelledby="directories-title"
      className="flex min-w-0 flex-col gap-5"
    >
      <div className="flex flex-col gap-3">
        <Breadcrumbs
          items={[
            { id: 'home', label: 'Главная', href: '/' },
            { id: 'directories', label: 'Справочники' },
          ]}
          renderLink={({ href, ...props }) => <Link {...props} to={href} />}
        />
        <div>
          <h1
            id="directories-title"
            className="text-2xl leading-8 font-semibold"
          >
            Справочники
          </h1>
          <p className="mt-1 text-sm leading-5 text-muted">
            Просмотр основных данных системы
          </p>
        </div>
      </div>
      <div
        aria-label="Справочники"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {DIRECTORIES.map((item) => (
          <DirectoryCard
            key={item.kind}
            title={item.title}
            description={item.description}
            icon={<item.icon className={item.iconClassName} />}
            count={
              counts[item.kind].isError
                ? undefined
                : counts[item.kind].data?.total
            }
            isLoading={counts[item.kind].isFetching && !counts[item.kind].data}
            isActive={kind === item.kind}
            onClick={() => updateParams('directory', item.kind)}
          />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl leading-7 font-semibold">{active.heading}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-84 max-w-full">
              <SearchInput
                aria-label="Поиск в справочнике"
                onClear={() => updateParams('search', '')}
                placeholder="Поиск по коду или данным записи…"
                value={search}
                onChange={(event) => updateParams('search', event.target.value)}
              />
            </div>
            <Button
              icon={<AddIcon className="size-5 shrink-0" />}
              onClick={() => setEditing({ kind })}
            >
              Добавить
            </Button>
          </div>
        </div>
        <p className="text-xs leading-4 text-muted">
          {kind === 'drivers' || kind === 'vehicles'
            ? 'Список загружается из API. Добавление и редактирование временно работают в памяти вкладки.'
            : 'Временные моковые данные: API этого справочника ещё не реализован.'}{' '}
          Изменения не сохраняются на сервере и сбрасываются после перезагрузки.
        </p>
        {query.isError ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 py-10 text-center"
          >
            <ResultIndicator variant="error" />
            <p>Не удалось загрузить справочник</p>
            <Button
              onClick={() => {
                void query.refetch()
                void counts[kind].refetch()
              }}
            >
              Повторить попытку
            </Button>
          </div>
        ) : !data ? (
          <div className="flex justify-center py-10">
            <Loader label="Загрузка справочника" />
          </div>
        ) : data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10">
            <p role="status">
              {page > 1
                ? 'На этой странице записей нет'
                : search.trim()
                  ? 'По вашему запросу ничего не найдено'
                  : 'В справочнике пока нет записей'}
            </p>
            {page > 1 && (
              <Button onClick={() => updateParams('page', '')}>
                На первую страницу
              </Button>
            )}
          </div>
        ) : (
          <>
            <div aria-busy={query.isFetching}>
              <DirectoriesTable
                kind={kind}
                records={data.items}
                onEdit={setEditing}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs leading-4 text-muted">
                Показано {(page - 1) * DIRECTORY_PAGE_SIZE + 1}–
                {(page - 1) * DIRECTORY_PAGE_SIZE + data.items.length} из{' '}
                {data.total}
              </p>
              <Pagination
                currentPage={page}
                pageCount={Math.ceil(data.total / DIRECTORY_PAGE_SIZE)}
                onPageChange={(value) => updateParams('page', String(value))}
                previousIcon={<ChevronLeftIcon className="size-5" />}
                nextIcon={<ChevronRightIcon className="size-5" />}
              />
            </div>
          </>
        )}
      </div>
      {editing?.kind === kind && (
        <DirectoryDialog
          key={`${kind}-${editing.record?.id ?? 'new'}`}
          {...editing}
          title={editing.record ? active.edit : active.add}
          vehicleTypes={vehicleTypes}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}
    </section>
  )
}
export default DirectoriesPage
