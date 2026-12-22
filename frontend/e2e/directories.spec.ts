import { expect, test } from 'playwright/test'

test('creates and edits directory records with native dialogs, keyboard menus and unchanged public codes', async ({
  page,
}, testInfo) => {
  const methods: string[] = []
  await page.route(/\/api\/(drivers|vehicles)(\?|$)/, async (route) => {
    methods.push(route.request().method())
    const url = new URL(route.request().url()),
      limit = Number(url.searchParams.get('limit'))
    await route.fulfill({ json: { items: [], total: 0, page: 1, limit } })
  })
  await page.goto('/directories')
  await expect(
    page.getByRole('heading', { name: 'Справочники', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('РЦ-0001', { exact: true })).toBeVisible()
  await page.screenshot({
    path: testInfo.outputPath('directories.png'),
    fullPage: true,
  })
  const add = page.getByRole('button', { name: 'Добавить', exact: true })
  await add.click()
  await expect(page.getByLabel('Статус')).toHaveValue('')
  await page.getByLabel('Название РЦ').fill('Новый центр')
  await page.getByLabel('Город').fill('Тверь')
  await page.getByLabel('Адрес').fill('Улица Приёмки, 1')
  await page.getByLabel('Статус').selectOption('unavailable')
  await page.screenshot({
    path: testInfo.outputPath('directory-form.png'),
    fullPage: true,
  })
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  const search = page.getByRole('searchbox', { name: 'Поиск в справочнике' })
  await search.fill('РЦ-0009')
  const row = page.getByRole('row').filter({ hasText: 'РЦ-0009' })
  await expect(row.getByText('Новый центр')).toBeVisible()
  const trigger = row.getByRole('button', { name: 'Действия: РЦ-0009' })
  await trigger.focus()
  await trigger.press('ArrowDown')
  const edit = page.getByRole('menuitem', { name: 'Редактировать' })
  await expect(edit).toBeFocused()
  await edit.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await expect(
    page.getByRole('menuitem', { name: 'Удалить', exact: true }),
  ).toBeDisabled()
  await page.getByRole('menuitem', { name: 'Редактировать' }).click()
  await expect(page.getByText('Код: РЦ-0009')).toBeVisible()
  await page.getByLabel('Город').fill('Казань')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(row.getByText('Казань')).toBeVisible()
  await add.click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(add).toBeFocused()
  await page
    .getByRole('button', { name: 'Транспортные средства', exact: true })
    .click()
  await expect(page.getByText('В справочнике пока нет записей')).toBeVisible()
  await add.click()
  await page.getByLabel('Госномер').fill('TEST-123')
  const type = page.getByRole('combobox', { name: 'Тип транспорта' })
  await type.fill('Нестандартный фургон')
  await type.press('Tab')
  await page.getByLabel('Максимальный вес, кг').fill('1200')
  await page.getByLabel('Максимальный объём, м³').fill('17,25')
  await page.getByLabel('Статус').selectOption('available')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByText('ТС-LOCAL-0001', { exact: true })).toBeVisible()
  await expect(
    page.getByText('Нестандартный фургон', { exact: true }),
  ).toBeVisible()
  expect(methods.every((method) => method === 'GET')).toBe(true)
  await page.reload()
  await expect(page.getByText('В справочнике пока нет записей')).toBeVisible()
})
