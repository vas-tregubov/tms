import { type ReactNode, useId } from 'react'

type DirectoryCardProps = {
  title: string
  description: string
  count?: number
  icon: ReactNode
  isLoading?: boolean
  isActive: boolean
  onClick: () => void
}

const DirectoryCard = ({
  title,
  description,
  count,
  icon,
  isActive,
  isLoading = false,
  onClick,
}: DirectoryCardProps) => {
  const descriptionId = useId()
  return (
    <button
      type="button"
      aria-label={title}
      aria-describedby={descriptionId}
      aria-pressed={isActive}
      onClick={onClick}
      className={`flex min-h-30 min-w-0 items-center gap-3 rounded-card border p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${isActive ? 'border-primary bg-primary-soft inset-ring inset-ring-primary' : 'border-border bg-surface hover:border-primary'}`}
    >
      <span
        aria-hidden="true"
        className="flex size-18 shrink-0 items-center justify-center"
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-base leading-6 font-semibold">{title}</span>
        <span id={descriptionId} className="text-xs leading-4 text-muted">
          {description}
          <span className="sr-only">
            {count === undefined ? '' : `, записей: ${count}`}
          </span>
        </span>
        <span className="text-xs leading-4 text-muted">
          {isLoading
            ? 'Загрузка…'
            : count === undefined
              ? 'Количество недоступно'
              : `Записей: ${count}`}
        </span>
      </span>
    </button>
  )
}
export default DirectoryCard
