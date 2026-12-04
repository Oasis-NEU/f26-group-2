import { expect, test } from '@playwright/test'

import { createUser, dateInDays, fillSellForm, logIn, uniqueSuffix } from './helpers.js'

// KAN-38: Clothing has an optional Size; Tickets have no Condition and need a
// future Event date.
test.describe('category-specific Sell fields (KAN-38)', () => {
  let user

  test.beforeAll(async () => {
    user = await createUser('cat')
  })

  test.beforeEach(async ({ page }) => {
    await logIn(page, user)
    await page.goto('/sell')
  })

  test('Clothing shows an optional Size field', async ({ page }) => {
    await expect(page.getByLabel('Size')).toHaveCount(0)
    await page.getByLabel('Category').selectOption('Clothing')
    const size = page.getByLabel('Size')
    await expect(size).toBeVisible()
    await expect(page.getByText('optional').filter({ hasText: 'optional' }).first()).toBeVisible()
    await expect(page.getByRole('group', { name: /Condition/ })).toBeVisible()
  })

  test('other categories do not show Size or Event date', async ({ page }) => {
    await page.getByLabel('Category').selectOption('Furniture')
    await expect(page.getByLabel('Size')).toHaveCount(0)
    await expect(page.getByLabel('Event date')).toHaveCount(0)
  })

  test('a Clothing listing with a size saves and shows it', async ({ page }) => {
    const title = `Hoodie e2e${uniqueSuffix()}`
    await fillSellForm(page, { title, category: 'Clothing', size: 'M', condition: 'Like new' })
    await expect(page.getByRole('heading', { name: 'Your listing is posted' })).toBeVisible()

    await page.goto(`/browse?q=${title.split(' ').pop()}`)
    await page.getByRole('link', { name: new RegExp(title) }).click()
    await expect(page.getByRole('list', { name: 'Item details' })).toContainText('Size M')
  })

  test('a Clothing listing without a size is fine', async ({ page }) => {
    await fillSellForm(page, { title: `Jacket e2e${uniqueSuffix()}`, category: 'Clothing', condition: 'Good' })
    await expect(page.getByRole('heading', { name: 'Your listing is posted' })).toBeVisible()
  })

  test('Tickets hide Condition and show a required Event date', async ({ page }) => {
    await page.getByLabel('Category').selectOption('Tickets')
    await expect(page.getByRole('group', { name: /Condition/ })).toHaveCount(0)
    await expect(page.getByRole('radio', { name: 'Good', exact: true })).toHaveCount(0)
    await expect(page.getByLabel('Event date')).toBeVisible()
  })

  test('Tickets without an event date are rejected', async ({ page }) => {
    await fillSellForm(page, { title: 'Tickets no date', category: 'Tickets', pickup: 'Online transfer' })
    await expect(page.getByText('Add the date of the event.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Your listing is posted' })).toHaveCount(0)
  })

  test('a past event date is rejected', async ({ page }) => {
    await fillSellForm(page, {
      title: 'Tickets past date',
      category: 'Tickets',
      eventDate: dateInDays(-3),
      pickup: 'Online transfer',
    })
    await expect(page.getByText('The event date can’t be in the past.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Your listing is posted' })).toHaveCount(0)
  })

  test('Tickets with a future date post with no condition and show the date', async ({ page }) => {
    const title = `Concert tickets e2e${uniqueSuffix()}`
    await fillSellForm(page, {
      title,
      category: 'Tickets',
      eventDate: dateInDays(14),
      pickup: 'Online transfer',
      payments: ['Venmo'],
    })
    await expect(page.getByRole('heading', { name: 'Your listing is posted' })).toBeVisible()

    await page.goto(`/browse?q=${title.split(' ').pop()}`)
    await page.getByRole('link', { name: new RegExp(title) }).click()
    await expect(page.getByText('Event date', { exact: true })).toBeVisible()
    const pills = page.getByRole('list', { name: 'Item details' })
    await expect(pills).toContainText('Tickets')
    for (const condition of ['New', 'Like new', 'Good', 'Fair', 'Old']) {
      await expect(pills.getByText(condition, { exact: true })).toHaveCount(0)
    }
  })
})
