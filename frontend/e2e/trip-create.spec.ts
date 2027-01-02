import { expect, test } from 'playwright/test'

type RouteSummary = { id: string; number: string }
type TripResponse = {
  startsAt: string
  endsAt: string
  number: string
  status: 'created' | 'assigned' | 'intransit' | 'completed'
  routes: RouteSummary[]
}

test('persists multiday Trips, ordered Routes and comments through the real API and PostgreSQL', async ({
  page,
  request,
}) => {
  test.skip(
    process.env.TRIP_SMOKE !== '1',
    'Run with TRIP_SMOKE=1 and a tms_test PostgreSQL database',
  )
  const api = 'http://127.0.0.1:55441/api'
  const drivers = (await (await request.get(`${api}/drivers`)).json()) as {
    items: { id: string }[]
  }
  const vehicles = (await (await request.get(`${api}/vehicles`)).json()) as {
    items: { id: string }[]
  }
  const routes = (await (
    await request.get(`${api}/routes?status=created`)
  ).json()) as { items: RouteSummary[] }
  const selected = [routes.items[1], routes.items[0]]

  await page.goto('/trips/new')
  await page.getByLabel('Дата рейса', { exact: true }).fill('2026-12-10')
  await page.getByLabel('Дата окончания', { exact: true }).fill('2026-12-12')
  await page.getByLabel('Время начала', { exact: true }).fill('22:00')
  await page.getByLabel('Время окончания', { exact: true }).fill('06:00')
  await page
    .getByLabel('Водитель', { exact: true })
    .selectOption(drivers.items[0].id)
  await page
    .getByLabel('Транспортное средство', { exact: true })
    .selectOption(vehicles.items[0].id)
  await page.getByLabel('Комментарий / особые условия').fill('PostgreSQL smoke')
  await page
    .getByRole('button', { name: 'Добавить маршрут', exact: true })
    .click()
  const selector = page.getByRole('dialog', {
    name: 'Добавить маршруты в рейс',
  })
  for (const route of selected)
    await selector
      .getByRole('checkbox', { name: `Выбрать ${route.number}`, exact: true })
      .check()
  await selector
    .getByRole('button', { name: 'Добавить в рейс', exact: true })
    .click()
  const draft = page.getByRole('table', { name: 'Маршруты в черновике' })
  await expect(
    draft.getByText(selected[0].number, { exact: true }),
  ).toBeVisible()
  // Viewing a Route in a new tab must preserve the draft in the original tab.
  await draft
    .getByRole('button', {
      name: `Действия маршрута ${selected[0].number}`,
      exact: true,
    })
    .click()
  const popupPromise = page.waitForEvent('popup')
  await page.getByRole('menuitem', { name: 'Посмотреть', exact: true }).click()
  const popup = await popupPromise
  await expect(
    popup.getByRole('heading', {
      name: `Маршрут ${selected[0].number}`,
      exact: true,
    }),
  ).toBeVisible()
  await popup.close()
  await expect(page.getByLabel('Дата окончания', { exact: true })).toHaveValue(
    '2026-12-12',
  )
  await page
    .getByRole('button', { name: 'Сохранить рейс', exact: true })
    .click()
  const success = page.getByRole('dialog', {
    name: 'Рейс сохранён',
    exact: true,
  })
  await expect(success).toBeVisible()
  await success
    .getByRole('button', { name: 'Открыть рейс', exact: true })
    .click()
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/)
  const id = page.url().split('/').at(-1)!
  const trip = (await (
    await request.get(`${api}/trips/${id}`)
  ).json()) as TripResponse
  expect(trip.startsAt).toBe('2026-12-10T22:00:00.000Z')
  expect(trip.endsAt).toBe('2026-12-12T06:00:00.000Z')
  expect(trip.routes.map((route) => route.id)).toEqual(
    selected.map((route) => route.id),
  )
  expect(trip.status).toBe('assigned')
  await page.reload()
  await expect(
    page.getByRole('heading', { name: `Рейс ${trip.number}`, exact: true }),
  ).toBeVisible()
  await expect(page.getByText('12.12.2026', { exact: true })).toBeVisible()
  await expect(
    page
      .getByRole('table', { name: 'История изменений рейса' })
      .getByText('System', { exact: true }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Редактировать', exact: true }).click()
  const edit = page.getByRole('dialog', {
    name: 'Редактирование рейса',
  })
  await edit
    .getByLabel('Комментарий / особые условия')
    .fill('Updated persisted comment')
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click()
  await expect(edit).not.toBeVisible()
  await page.reload()
  await expect(
    page.getByText('Updated persisted comment', { exact: true }),
  ).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Хлебные крошки' })
    .getByRole('link', { name: 'Рейсы', exact: true })
    .click()
  await page.reload()
  await expect(
    page.getByRole('link', { name: trip.number, exact: true }),
  ).toBeVisible()
  const persistedRow = page
    .getByRole('table', { name: 'Рейсы', exact: true })
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: trip.number, exact: true }) })
  await expect(
    persistedRow.getByText('10.12.2026', { exact: true }),
  ).toBeVisible()
  const interval = persistedRow.getByText('22:00–06:00', { exact: true })
  await expect(interval).toBeVisible()
  await expect(interval).toHaveAttribute(
    'title',
    '10.12.2026 22:00–12.12.2026 06:00',
  )

  const reorder = [...selected].reverse()
  const editableTrip = (await (
    await request.get(`${api}/trips/${id}`)
  ).json()) as TripResponse
  expect(editableTrip.status).toBe('assigned')
  const reordered = await request.patch(`${api}/trips/${id}`, {
    data: { routeIds: reorder.map((route) => route.id) },
  })
  expect(reordered.status()).toBe(200)
  const reorderedTrip = (await reordered.json()) as TripResponse
  expect(reorderedTrip.status).toBe('assigned')
  expect(reorderedTrip.routes.map((route) => route.id)).toEqual(
    reorder.map((route) => route.id),
  )

  const body = {
    startsAt: trip.startsAt,
    endsAt: trip.endsAt,
    driverId: drivers.items[0].id,
    vehicleId: vehicles.items[0].id,
    routeIds: selected.map((route) => route.id),
  }
  const duplicate = await request.post(`${api}/trips`, { data: body })
  expect(duplicate.status()).toBe(409)
  expect((await duplicate.json()).code).toBe('ROUTE_ALREADY_ASSIGNED')
  const free = routes.items.find((route) => !body.routeIds.includes(route.id))!
  const overlap = await request.post(`${api}/trips`, {
    data: { ...body, routeIds: [free.id], vehicleId: vehicles.items[1].id },
  })
  expect(overlap.status()).toBe(409)
  expect((await overlap.json()).code).toBe('DRIVER_BUSY')
  const start = await request.patch(`${api}/trips/${id}/status`, {
    data: { status: 'intransit' },
  })
  expect(start.status()).toBe(200)
  const inTransit = (await (
    await request.get(`${api}/trips/${id}`)
  ).json()) as TripResponse
  expect(inTransit.status).toBe('intransit')
  const forbidden = await request.patch(`${api}/trips/${id}`, {
    data: { routeIds: [free.id] },
  })
  expect(forbidden.status()).toBe(409)
  expect((await forbidden.json()).code).toBe('TRIP_STARTED')
  const afterForbiddenPatch = (await (
    await request.get(`${api}/trips/${id}`)
  ).json()) as TripResponse
  expect(afterForbiddenPatch.status).toBe('intransit')
  expect(afterForbiddenPatch.routes.map((route) => route.id)).toEqual(
    reorder.map((route) => route.id),
  )

  await page.getByRole('link', { name: trip.number, exact: true }).click()
  await page
    .getByRole('table', { name: 'Маршруты в рейсе' })
    .getByRole('link', { name: selected[0].number, exact: true })
    .click()
  await expect(
    page.getByRole('heading', {
      name: `Маршрут ${selected[0].number}`,
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('region', { name: 'Статус маршрута', exact: true })
      .getByLabel('Изменить статус'),
  ).toHaveValue('assigned')
})

test('plans without resources, assigns and clears them, and changes status through the real UI', async ({
  page,
  request,
}) => {
  test.skip(
    process.env.TRIP_SMOKE !== '1',
    'Requires isolated tms_test smoke API',
  )
  const api = 'http://127.0.0.1:55441/api'
  const drivers = (await (await request.get(`${api}/drivers`)).json()) as {
    items: { id: string }[]
  }
  const vehicles = (await (await request.get(`${api}/vehicles`)).json()) as {
    items: { id: string }[]
  }
  const routes = (await (
    await request.get(`${api}/routes?status=created`)
  ).json()) as { items: RouteSummary[] }
  const route = routes.items[0]
  await page.goto('/trips/new')
  await page.getByLabel('Дата рейса', { exact: true }).fill('2026-12-14')
  await page.getByLabel('Время начала', { exact: true }).fill('09:00')
  await page.getByLabel('Время окончания', { exact: true }).fill('18:00')
  await page
    .getByRole('button', { name: 'Добавить маршрут', exact: true })
    .click()
  const picker = page.getByRole('dialog', { name: 'Добавить маршруты в рейс' })
  await picker
    .getByRole('checkbox', { name: `Выбрать ${route.number}`, exact: true })
    .check()
  await picker
    .getByRole('button', { name: 'Добавить в рейс', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'Сохранить рейс', exact: true })
    .click()
  await page
    .getByRole('dialog', { name: 'Рейс сохранён' })
    .getByRole('button', { name: 'Открыть рейс' })
    .click()
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/)
  const id = page.url().split('/').at(-1)!
  const status = page
    .getByRole('region', { name: 'Статус рейса', exact: true })
    .getByLabel('Изменить статус')
  await expect(status).toHaveValue('created')
  await expect(status).toBeDisabled()
  const info = page.getByRole('region', {
    name: 'Общая информация',
    exact: true,
  })
  await expect(info.getByText('—', { exact: true })).toHaveCount(3)
  await page.reload()
  await expect(status).toHaveValue('created')

  const edit = page.getByRole('dialog', { name: 'Редактирование рейса' })
  await page.getByRole('button', { name: 'Редактировать', exact: true }).click()
  await edit
    .getByLabel('Водитель', { exact: true })
    .selectOption(drivers.items[0].id)
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click()
  await expect(edit).not.toBeVisible()
  await expect(status).toHaveValue('created')

  await page.getByRole('button', { name: 'Редактировать', exact: true }).click()
  await edit
    .getByLabel('Автомобиль', { exact: true })
    .selectOption(vehicles.items[0].id)
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click()
  await expect(edit).not.toBeVisible()
  await expect(status).toHaveValue('assigned')

  await page.getByRole('button', { name: 'Редактировать', exact: true }).click()
  await edit
    .getByLabel('Водитель', { exact: true })
    .selectOption(drivers.items[1].id)
  await edit.getByLabel('Автомобиль', { exact: true }).selectOption('')
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click()
  await expect(edit).not.toBeVisible()
  await expect(status).toHaveValue('created')
  const cleared = (await (await request.get(`${api}/trips/${id}`)).json()) as {
    driver: { id: string }
    vehicle: null
  }
  expect(cleared.driver.id).toBe(drivers.items[1].id)
  expect(cleared.vehicle).toBeNull()

  await page.getByRole('button', { name: 'Редактировать', exact: true }).click()
  await edit
    .getByLabel('Автомобиль', { exact: true })
    .selectOption(vehicles.items[1].id)
  await edit
    .getByRole('button', { name: 'Сохранить изменения', exact: true })
    .click()
  await expect(edit).not.toBeVisible()
  await expect(status).toHaveValue('assigned')
  await status.selectOption('intransit')
  await expect(status).toHaveValue('intransit')
  await expect(
    page.getByRole('button', { name: 'Редактировать', exact: true }),
  ).toBeDisabled()
  await status.selectOption('completed')
  await expect(page.getByRole('alert')).toContainText('Завершите все маршруты')
  await expect(status).toHaveValue('intransit')
  const unchangedRoute = (await (
    await request.get(`${api}/routes/${route.id}`)
  ).json()) as { status: string }
  expect(unchangedRoute.status).toBe('assigned')
  await page.reload()
  await expect(status).toHaveValue('intransit')
})
