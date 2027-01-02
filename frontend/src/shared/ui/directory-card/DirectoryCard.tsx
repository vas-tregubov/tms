import type { ReactNode } from 'react'

type DirectoryCardProps = {
  title: string
  icon: ReactNode
  isActive: boolean
  onClick: () => void
}

const DirectoryCard = ({
  title,
  icon,
  isActive,
  onClick,
}: DirectoryCardProps) => {
  return (
    <button
      type="button"
      aria-label={title}
      aria-pressed={isActive}
      onClick={onClick}
      className={`flex min-h-24 min-w-0 items-center gap-3 rounded-card border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${isActive ? 'border-primary bg-primary-soft inset-ring inset-ring-primary' : 'border-border bg-surface hover:border-primary'}`}
    >
      <span
        aria-hidden="true"
        className="flex size-16 shrink-0 items-center justify-center"
      >
        {icon}
      </span>
      <span className="min-w-0 text-base leading-6 font-semibold break-words">
        {title}
      </span>
    </button>
  )
}
export default DirectoryCard
