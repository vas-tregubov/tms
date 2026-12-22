import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'

import UserMenuTrigger from '@/shared/ui/user-menu-trigger'

const meta = {
  title: 'Shared/UI/UserMenuTrigger',
  component: UserMenuTrigger,
  tags: ['autodocs'],
  args: {
    initials: 'АП',
    name: 'Алексей Петров',
    role: 'Диспетчер',
    onClick: fn(),
  },
  decorators: [
    (Story) => (
      <div className="min-h-80 w-[360px] max-w-full p-6">
        <div className="flex justify-end">
          <Story />
        </div>
        <button type="button" className="mt-56 text-sm text-foreground">
          Следующий элемент
        </button>
      </div>
    ),
  ],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'User menu composed from Avatar, ActionMenuItem and shared Figma icons. Supports pointer and keyboard opening, ArrowUp/Down, Home/End, Escape, Tab and outside dismissal. Optional onEditProfile/onLogout callbacks belong to the consumer. Without callbacks, selecting an action reports that it is unavailable; authentication and profile editing are not implemented. The role prop is a display label, not a permission.',
      },
    },
  },
} satisfies Meta<typeof UserMenuTrigger>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: /Алексей Петров/ }),
    )
  },
}

export const Hover: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.hover(
      within(canvasElement).getByRole('button', { name: /Алексей Петров/ }),
    )
  },
}

export const Focus: Story = {
  play: async ({ canvasElement }) => {
    within(canvasElement)
      .getByRole('button', { name: /Алексей Петров/ })
      .focus()
  },
}

export const Interactive: Story = {
  args: { onEditProfile: fn(), onLogout: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const trigger = canvas.getByRole('button', { name: /Алексей Петров/ })
    await userEvent.click(trigger)
    const edit = canvas.getByRole('menuitem', { name: 'Редактировать профиль' })
    const logout = canvas.getByRole('menuitem', { name: 'Выйти' })
    await expect(edit).toHaveFocus()
    await userEvent.keyboard('{End}')
    await expect(logout).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(edit).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    await expect(logout).toHaveFocus()
    await userEvent.keyboard('{Home}{Enter}')
    await expect(args.onEditProfile).toHaveBeenCalledTimes(1)
    await expect(trigger).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{Enter}')
    await expect(args.onLogout).toHaveBeenCalledTimes(1)
    await userEvent.keyboard('{Enter}{Escape}')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(trigger).toHaveFocus()
    await userEvent.keyboard(' ')
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await userEvent.tab()
    await expect(
      canvas.getByRole('button', { name: 'Следующий элемент' }),
    ).toHaveFocus()
    await userEvent.click(trigger)
    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(trigger)
    await userEvent.click(
      canvas.getByRole('button', { name: 'Следующий элемент' }),
    )
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  },
}

export const UnavailableActions: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const trigger = canvas.getByRole('button', { name: /Алексей Петров/ })
    await userEvent.click(trigger)
    await userEvent.click(canvas.getByRole('menuitem', { name: 'Выйти' }))
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Выход из учётной записи пока недоступен.',
    )
    await expect(trigger).toHaveFocus()
  },
}
