import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import UserMenuTrigger from './UserMenuTrigger'

const user = { initials: 'АП', name: 'Алексей Петров', role: 'Диспетчер' }
const getTrigger = () => screen.getByRole('button', { name: /Алексей Петров/ })

it('toggles the menu and dismisses on outside pointer interaction without stealing focus', () => {
  render(
    <>
      <UserMenuTrigger {...user} />
      <button>Снаружи</button>
    </>,
  )
  const trigger = getTrigger()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(trigger)
  expect(screen.getByRole('menu')).toBeTruthy()
  expect(document.activeElement).toBe(
    screen.getByRole('menuitem', { name: 'Редактировать профиль' }),
  )
  fireEvent.click(trigger)
  expect(screen.queryByRole('menu')).toBeNull()
  fireEvent.click(trigger)
  const outside = screen.getByRole('button', { name: 'Снаружи' })
  fireEvent.pointerDown(outside)
  act(() => outside.focus())
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(outside)
})

it('navigates with arrows, Home and End and restores the trigger on Escape', () => {
  render(<UserMenuTrigger {...user} />)
  const trigger = getTrigger()
  fireEvent.keyDown(trigger, { key: 'ArrowUp' })
  const [first, last] = screen.getAllByRole('menuitem')
  expect(document.activeElement).toBe(last)
  fireEvent.keyDown(last, { key: 'ArrowDown' })
  expect(document.activeElement).toBe(first)
  fireEvent.keyDown(first, { key: 'ArrowUp' })
  expect(document.activeElement).toBe(last)
  fireEvent.keyDown(last, { key: 'Home' })
  expect(document.activeElement).toBe(first)
  fireEvent.keyDown(first, { key: 'End' })
  expect(document.activeElement).toBe(last)
  fireEvent.keyDown(last, { key: 'Escape' })
  expect(screen.queryByRole('menu')).toBeNull()
  expect(document.activeElement).toBe(trigger)
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  expect(document.activeElement).toBe(screen.getAllByRole('menuitem')[0])
})

it('closes for Tab without preventing native navigation and dismisses when focus leaves', () => {
  render(
    <>
      <UserMenuTrigger {...user} />
      <button>Снаружи</button>
    </>,
  )
  const trigger = getTrigger()
  fireEvent.click(trigger)
  expect(
    fireEvent.keyDown(screen.getAllByRole('menuitem')[0], { key: 'Tab' }),
  ).toBe(true)
  expect(screen.queryByRole('menu')).toBeNull()
  fireEvent.click(trigger)
  act(() => screen.getByRole('button', { name: 'Снаружи' }).focus())
  expect(screen.queryByRole('menu')).toBeNull()
})

it.each(['Редактировать профиль', 'Выйти'])(
  'delegates %s exactly once and closes',
  (label) => {
    const onEditProfile = vi.fn()
    const onLogout = vi.fn()
    render(
      <UserMenuTrigger
        {...user}
        onEditProfile={onEditProfile}
        onLogout={onLogout}
      />,
    )
    fireEvent.click(getTrigger())
    fireEvent.click(screen.getByRole('menuitem', { name: label }))
    expect(onEditProfile).toHaveBeenCalledTimes(
      label === 'Редактировать профиль' ? 1 : 0,
    )
    expect(onLogout).toHaveBeenCalledTimes(label === 'Выйти' ? 1 : 0)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(getTrigger())
    expect(screen.getByRole('status').textContent).toBe('')
  },
)

it.each([
  ['Редактировать профиль', 'Редактирование профиля пока недоступно.'],
  ['Выйти', 'Выход из учётной записи пока недоступен.'],
])(
  'reports unavailable %s honestly and clears the message on reopening',
  (label, message) => {
    render(<UserMenuTrigger {...user} />)
    fireEvent.click(getTrigger())
    fireEvent.click(screen.getByRole('menuitem', { name: label }))
    expect(screen.getByRole('status').textContent).toBe(message)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(getTrigger())
    fireEvent.click(getTrigger())
    expect(screen.getByRole('status').textContent).toBe('')
  },
)

it('preserves the legacy click callback', () => {
  const onClick = vi.fn()
  render(<UserMenuTrigger {...user} onClick={onClick} />)
  fireEvent.click(getTrigger())
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('menu')).toBeTruthy()
})
