import { expect, test } from 'playwright/test'

const mockRoutes = [
  {
    id: 'route-001',
    number: 'MR-000123',
    date: '2026-11-02',
    status: 'assigned',
    startPoint: {
      id: 'dc-001',
      type: 'distribution-center',
      name: 'РЦ Северный',
    },
    endPoint: {
      id: 'point-001',
      type: 'logistics-point',
      name: 'Логистический пункт Центральный',
    },
    startTime: '09:00',
    endTime: '10:30',
  },
  {
    id: 'route-002',
    number: 'MR-000122',
    date: '2026-11-02',
    status: 'created',
    startPoint: {
      id: 'point-001',
      type: 'logistics-point',
      name: 'Логистический пункт Центральный',
    },
    endPoint: {
      id: 'dc-001',
      type: 'distribution-center',
      name: 'РЦ Северный',
    },
    startTime: '11:00',
    endTime: '12:30',
  },
]

test('keeps Routes filters through Details, breadcrumbs and browser Back', async ({
  page,
}) => {
  // Only the List uses HTTP at this integration stage; Details still uses mocks.
  await page.route('**/api/routes?*', async (request) => {
    const params = new URL(request.request().url()).searchParams
    const search = params.get('search')?.toLowerCase() ?? ''
    const status = params.get('status')
    const items = mockRoutes.filter(
      (route) =>
        (!status || route.status === status) &&
        [route.number, route.startPoint.name, route.endPoint.name].some(
          (text) => text.toLowerCase().includes(search),
        ),
    )

    await request.fulfill({
      json: { items, total: items.length, page: 1, limit: 5 },
    })
  })
  await page.goto('/routes')
  const table = page.getByRole('table', { name: 'Маршруты', exact: true })
  await expect(table).toBeVisible()
  await page.getByRole('searchbox', { name: 'Поиск' }).fill('Северный')
  await page
    .getByRole('combobox', { name: 'Статус', exact: true })
    .selectOption('assigned')
  await expect(table.getByRole('link')).toHaveCount(1)
  await expect(
    table.getByRole('link', { name: 'MR-000123', exact: true }),
  ).toBeVisible()
  await expect(
    table.getByRole('link', { name: 'MR-000122', exact: true }),
  ).toHaveCount(0)
  const filteredUrl = page.url()

  await table.getByRole('link', { name: 'MR-000123', exact: true }).click()
  await expect(page).toHaveURL(/\/routes\/route-001$/)
  await expect(
    page.getByRole('heading', { name: 'Маршрут MR-000123', exact: true }),
  ).toBeVisible()
  const information = page.getByRole('region', { name: 'Общая информация' })
  await expect(
    information.getByText('РЦ Северный', { exact: true }),
  ).toBeVisible()
  await expect(
    information.getByText('02.11.2026', { exact: true }),
  ).toBeVisible()

  await page
    .getByRole('navigation', { name: 'Хлебные крошки' })
    .getByRole('link', { name: 'Маршруты', exact: true })
    .click()
  await expect(page).toHaveURL(filteredUrl)
  await expect(page.getByRole('searchbox', { name: 'Поиск' })).toHaveValue(
    'Северный',
  )
  await expect(
    page.getByRole('combobox', { name: 'Статус', exact: true }),
  ).toHaveValue('assigned')
  await expect(table.getByRole('link')).toHaveCount(1)

  await table.getByRole('link', { name: 'MR-000123', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Маршрут MR-000123', exact: true }),
  ).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(filteredUrl)
  await expect(page.getByRole('searchbox', { name: 'Поиск' })).toHaveValue(
    'Северный',
  )
  await expect(
    page.getByRole('combobox', { name: 'Статус', exact: true }),
  ).toHaveValue('assigned')
  await expect(table.getByRole('link')).toHaveCount(1)
  await expect(
    table.getByRole('link', { name: 'MR-000123', exact: true }),
  ).toBeVisible()
})
