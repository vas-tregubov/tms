import {
  httpPage,
  installDialogTestMethods,
  makeTripStore,
  tripFixtureResponse,
  tripRoutes,
} from '@/test/tripFixtures'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { baseApi } from '@/shared/api'

import RouteSelector from './RouteSelector'

installDialogTestMethods()
let store: ReturnType<typeof makeTripStore>
const fetch = vi.fn<typeof globalThis.fetch>()
beforeEach(() => {
  store = makeTripStore()
  fetch
    .mockReset()
    .mockImplementation((input) => tripFixtureResponse(input as Request))
  vi.stubGlobal('fetch', fetch)
})
afterEach(() => {
  store.dispatch(baseApi.util.resetApiState())
  vi.unstubAllGlobals()
})

it('requests available server Routes and prevents adding an already selected Route twice', async () => {
  const add = vi.fn()
  render(
    <Provider store={store}>
      <RouteSelector
        addedIds={[tripRoutes[0].id]}
        onClose={vi.fn()}
        onAdd={add}
      />
    </Provider>,
  )
  const alreadyAdded = await screen.findByRole('checkbox', {
    name: `Выбрать ${tripRoutes[0].number}`,
  })
  expect((alreadyAdded as HTMLInputElement).disabled).toBe(true)
  fireEvent.click(
    screen.getByRole('checkbox', { name: `Выбрать ${tripRoutes[1].number}` }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Добавить в рейс' }))
  expect(add).toHaveBeenCalledWith([tripRoutes[1].id])
  expect(
    new URL((fetch.mock.calls[0][0] as Request).url).searchParams.get('status'),
  ).toBe('created')
})

it('retains selection across server pages and delegates search to the backend', async () => {
  fetch.mockImplementation(async (input) => {
    const url = new URL((input as Request).url),
      page = Number(url.searchParams.get('page'))
    return Response.json(httpPage([tripRoutes[page - 1]], 11, page, 10))
  })
  const add = vi.fn()
  render(
    <Provider store={store}>
      <RouteSelector addedIds={[]} onClose={vi.fn()} onAdd={add} />
    </Provider>,
  )
  fireEvent.click(
    await screen.findByRole('checkbox', {
      name: `Выбрать ${tripRoutes[0].number}`,
    }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  fireEvent.click(
    await screen.findByRole('checkbox', {
      name: `Выбрать ${tripRoutes[1].number}`,
    }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Добавить в рейс' }))
  expect(add).toHaveBeenCalledWith(tripRoutes.map((route) => route.id))
  fireEvent.change(screen.getByRole('searchbox', { name: 'Поиск' }), {
    target: { value: 'server search' },
  })
  await waitFor(() =>
    expect(
      Object.fromEntries(
        new URL((fetch.mock.calls.at(-1)![0] as Request).url).searchParams,
      ),
    ).toMatchObject({ page: '1', search: 'server search' }),
  )
})
