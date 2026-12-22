import {
  type MouseEventHandler,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import ChevronDownIcon from '@/shared/assets/icons/chevron-down.svg?react'
import EditUserIcon from '@/shared/assets/icons/edit-user.svg?react'
import LogoutIcon from '@/shared/assets/icons/logout.svg?react'
import { ActionMenuItem } from '@/shared/ui/action-menu'
import Avatar from '@/shared/ui/avatar'

type UserMenuTriggerProps = {
  initials: string
  name: string
  role: string
  onClick?: MouseEventHandler<HTMLButtonElement>
  onEditProfile?: () => void
  onLogout?: () => void
}

const UserMenuTrigger = ({
  initials,
  name,
  role,
  onClick,
  onEditProfile,
  onLogout,
}: UserMenuTriggerProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const [message, setMessage] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const focusLast = useRef(false)
  const id = useId()
  const getItems = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]',
      ) ?? [],
    )

  const close = (restoreFocus = false) => {
    setIsOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!isOpen) return
    const items = getItems()
    const initial = focusLast.current ? items.at(-1) : items[0]
    initial?.focus()
  }, [isOpen])

  useEffect(() => {
    if (!isOpen && !message) return
    const dismissOutside = (event: Event) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setIsOpen(false)
        setMessage('')
      }
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setIsOpen(false)
      setMessage('')
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('focusin', dismissOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('focusin', dismissOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [isOpen, message])

  const select = (action: (() => void) | undefined, unavailable: string) => {
    close(true)
    if (action) action()
    else setMessage(unavailable)
  }
  const user = (
    <>
      <span aria-hidden="true" className="inline-flex shrink-0">
        <Avatar initials={initials} />
      </span>
      <span className="flex min-w-0 flex-col items-start">
        <span className="text-sm leading-5 font-medium text-foreground">
          {name}
        </span>
        <span className="text-xs leading-4 font-normal text-muted">{role}</span>
      </span>
    </>
  )

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        id={`${id}-trigger`}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${id}-menu` : undefined}
        onClick={(event) => {
          onClick?.(event)
          if (event.defaultPrevented) return
          focusLast.current = false
          setMessage('')
          setIsOpen((previous) => !previous)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          focusLast.current = event.key === 'ArrowUp'
          setMessage('')
          if (isOpen) {
            const items = getItems()
            const initial = focusLast.current ? items.at(-1) : items[0]
            initial?.focus()
          } else setIsOpen(true)
        }}
        className={`inline-flex cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-left whitespace-nowrap transition-colors hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:inset-ring focus-visible:inset-ring-primary focus-visible:outline-none ${isOpen ? 'bg-surface-muted' : 'bg-transparent'}`}
      >
        {user}
        <ChevronDownIcon
          aria-hidden="true"
          className={`size-5 shrink-0 text-muted ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && (
        <div
          ref={menuRef}
          id={`${id}-menu`}
          role="menu"
          aria-labelledby={`${id}-trigger`}
          className="absolute top-full right-0 z-50 mt-1 w-[248px] max-w-[calc(100vw-2rem)] rounded-control border border-border bg-surface p-1 text-foreground shadow-card"
          onMouseDown={(event) => {
            if (
              !(event.target instanceof Element) ||
              !event.target.closest('[role="menuitem"]')
            )
              event.preventDefault()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              close(true)
              return
            }
            const items = getItems()
            const index = items.indexOf(
              document.activeElement as HTMLButtonElement,
            )
            let next: HTMLButtonElement | undefined
            switch (event.key) {
              case 'ArrowDown':
                next = items[(index + 1) % items.length]
                break
              case 'ArrowUp':
                next = items[(index - 1 + items.length) % items.length]
                break
              case 'Home':
                next = items[0]
                break
              case 'End':
                next = items.at(-1)
                break
              default:
                return
            }
            event.preventDefault()
            next?.focus()
          }}
        >
          <div
            role="presentation"
            className="flex items-center gap-2 px-3 py-2"
          >
            {user}
          </div>
          <div role="separator" className="h-px bg-border" />
          <ActionMenuItem
            icon={<EditUserIcon className="size-5" />}
            onClick={() =>
              select(onEditProfile, 'Редактирование профиля пока недоступно.')
            }
          >
            Редактировать профиль
          </ActionMenuItem>
          <ActionMenuItem
            icon={<LogoutIcon className="size-5" />}
            onClick={() =>
              select(onLogout, 'Выход из учётной записи пока недоступен.')
            }
          >
            Выйти
          </ActionMenuItem>
        </div>
      )}
      <div
        role="status"
        className={
          message
            ? 'absolute top-full right-0 z-50 mt-1 w-[248px] max-w-[calc(100vw-2rem)] rounded-control border border-border bg-surface p-3 text-sm leading-5 text-muted shadow-card'
            : 'sr-only'
        }
      >
        {message}
      </div>
    </div>
  )
}

export default UserMenuTrigger
