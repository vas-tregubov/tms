import { expect, test } from 'playwright/test'

type RouteSummary = { id: string; number: string }
type TripResponse = {
  startsAt: string
  endsAt: string
  number: string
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
  expect(trip.startsAt).toBe('2026-12-10T19:00:00.000Z')
  expect(trip.endsAt).toBe('2026-12-12T03:00:00.000Z')
  expect(trip.routes.map((route) => route.id)).toEqual(
    selected.map((route) => route.id),
  )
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
    name: 'Редактирование комментария рейса',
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
  await expect(
    page.getByText('22:00–12.12.2026 06:00', { exact: true }),
  ).toBeVisible()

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
  const forbidden = await request.patch(`${api}/trips/${id}`, {
    data: { routeIds: [free.id] },
  })
  expect(forbidden.status()).toBe(409)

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
