import { expect, test } from '@playwright/test'

import { createUser, logIn, seedListing, uniqueSuffix } from './helpers.js'

// Phone-width layout checks (375 px): no sideways scrolling, and the Messages
// icon is available in the nav.
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })

async function expectNoHorizontalScroll(page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
}

test.describe('mobile (375px)', () => {
  let user, listingId
  const title = `Mobile check lamp e2e${uniqueSuffix()}`

  test.beforeAll(async () => {
    user = await createUser('mobile')
    const other = await createUser('mobileseller')
    listingId = await seedListing(other, {
      title,
      description: 'A long description to check wrapping. '.repeat(10),
      open_to_trade: true,
      payment_methods: ['cash', 'trade'],
    })
  })

  test.beforeEach(async ({ page }) => {
    await logIn(page, user)
  })

  test('Browse fits the screen and shows the Messages icon', async ({ page }) => {
    await page.goto('/browse')
    await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Messages' })).toBeVisible()
    await expectNoHorizontalScroll(page)
  })

  test('a listing page fits the screen and shows the actions', async ({ page }) => {
    await page.goto(`/listings/${listingId}`)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Message seller' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Messages' })).toBeVisible()
    await expectNoHorizontalScroll(page)
  })

  test('the Sell form fits the screen and shows the Messages icon', async ({ page }) => {
    await page.goto('/sell')
    await expect(page.getByRole('heading', { name: 'Sell an item' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Messages' })).toBeVisible()
    await expectNoHorizontalScroll(page)
  })

  test('the Sell form for Tickets fits the screen', async ({ page }) => {
    await page.goto('/sell')
    await page.getByLabel('Category').selectOption('Tickets')
    await expect(page.getByLabel('Event date')).toBeVisible()
    await expectNoHorizontalScroll(page)
  })
})
