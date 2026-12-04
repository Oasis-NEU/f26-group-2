import { expect, test } from '@playwright/test'

import { PHOTO, createUser, fillSellForm, logIn, uniqueSuffix } from './helpers.js'

// The demo path, one behavior per test, in order. Seller and buyer are fresh
// users per run (so the per-user rate limits never trip) and each has their
// own browser context, kept open between the steps.
test.describe.serial('demo path: post, find, message, trade, sell', () => {
  const suffix = uniqueSuffix()
  const title = `Standing desk e2e${suffix}`
  const price = '40'
  let seller, buyer, sellerPage, buyerPage, sellerContext, buyerContext

  test.beforeAll(async ({ browser }) => {
    seller = await createUser('seller')
    buyer = await createUser('buyer')
    sellerContext = await browser.newContext()
    buyerContext = await browser.newContext()
    sellerPage = await sellerContext.newPage()
    buyerPage = await buyerContext.newPage()
    await logIn(sellerPage, seller)
    await logIn(buyerPage, buyer)
  })

  test.afterAll(async () => {
    await sellerContext?.close()
    await buyerContext?.close()
  })

  test('seller posts a listing with a photo', async () => {
    await fillSellForm(sellerPage, {
      title,
      description: 'Adjustable standing desk, barely used.',
      category: 'Furniture',
      condition: 'Good',
      price,
      payments: ['Cash', 'Open to trades'],
      pickup: 'Snell Library',
    })
    await expect(sellerPage.getByRole('heading', { name: 'Your listing is posted' })).toBeVisible()
  })

  test('the new listing is on the seller dashboard as active', async () => {
    await sellerPage.goto('/dashboard')
    const row = sellerPage.getByRole('listitem').filter({ hasText: title }).filter({ has: sellerPage.getByLabel('Status') })
    await expect(row).toBeVisible()
    await expect(row.getByLabel('Status')).toHaveValue('active')
    await expect(row.locator('img')).toHaveCount(1)
  })

  test('buyer finds the listing with search', async () => {
    await buyerPage.goto('/browse')
    await buyerPage.getByRole('searchbox', { name: 'Search listings' }).fill(`e2e${suffix}`)
    await buyerPage.getByRole('button', { name: 'Search' }).click()
    await expect(buyerPage).toHaveURL(new RegExp(`q=e2e${suffix}`))
    await expect(buyerPage.getByRole('link', { name: new RegExp(title) })).toBeVisible()
    await expect(buyerPage.getByRole('status').filter({ hasText: /listing/ })).toHaveText('1 listing')
  })

  test('filters narrow the results (category, price, condition, payment, pickup)', async () => {
    const q = `/browse?q=e2e${suffix}`
    const card = buyerPage.getByRole('link', { name: new RegExp(title) })

    // Matching filters keep it.
    await buyerPage.goto(`${q}&category=Furniture`)
    await expect(card).toBeVisible()
    await buyerPage.getByLabel('Maximum price').fill('50')
    await buyerPage.getByRole('checkbox', { name: 'Good', exact: true }).check()
    await buyerPage.getByRole('checkbox', { name: 'Open to trade', exact: true }).check()
    await buyerPage.getByRole('checkbox', { name: 'Snell Library', exact: true }).check()
    await expect(card).toBeVisible()

    // A price ceiling below the price removes it.
    await buyerPage.getByLabel('Maximum price').fill('10')
    await expect(card).toHaveCount(0)
    await expect(buyerPage.getByText('No listings match')).toBeVisible()

    // Clearing everything brings it back.
    await buyerPage.getByRole('button', { name: 'Clear all' }).first().click()
    await expect(card).toBeVisible()
  })

  test('a different category chip excludes the listing', async () => {
    await buyerPage.goto(`/browse?q=e2e${suffix}`)
    await buyerPage.getByRole('button', { name: 'Textbooks', exact: true }).click()
    await expect(buyerPage.getByRole('link', { name: new RegExp(title) })).toHaveCount(0)
  })

  test('buyer opens the listing and sees its details', async () => {
    await buyerPage.goto(`/browse?q=e2e${suffix}`)
    await buyerPage.getByRole('link', { name: new RegExp(title) }).click()
    await expect(buyerPage).toHaveURL(/\/listings\//)
    await expect(buyerPage.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(buyerPage.getByText(`$${price}`, { exact: true })).toBeVisible()
    await expect(buyerPage.getByRole('list', { name: 'Item details' })).toContainText('Furniture')
    await expect(buyerPage.getByRole('link', { name: seller.name }).first()).toBeVisible()
    await expect(buyerPage.getByRole('img', { name: `${title}, photo 1` })).toBeVisible()
    await expect(buyerPage.getByRole('button', { name: 'Offer a trade' })).toBeVisible()
  })

  test('buyer messages the seller', async () => {
    await buyerPage.getByRole('link', { name: 'Message seller' }).click()
    await expect(buyerPage).toHaveURL(/\/messages\/new\//)
    await buyerPage.getByLabel(`Message ${seller.name}`).fill('Hi! Is the desk still available?')
    await buyerPage.getByRole('button', { name: 'Send' }).click()
    await expect(buyerPage).toHaveURL(/\/messages\/[0-9a-f-]{36}/)
    await expect(buyerPage.getByRole('list', { name: `Messages with ${seller.name}` })).toContainText(
      'Hi! Is the desk still available?',
    )
  })

  test('seller sees the unread message and replies', async () => {
    await sellerPage.goto('/browse')
    // Nav dot (checked on page load).
    await expect(sellerPage.getByRole('link', { name: /Messages\s*,\s*new messages/ }).first()).toBeAttached()

    await sellerPage.goto('/messages')
    const row = sellerPage.getByRole('link', { name: new RegExp(buyer.name) })
    await expect(row).toContainText('1 unread message')
    await expect(row).toContainText('Hi! Is the desk still available?')
    await row.click()

    await expect(sellerPage.getByRole('list', { name: `Messages with ${buyer.name}` })).toContainText(
      'Hi! Is the desk still available?',
    )
    await sellerPage.getByLabel(`Message ${buyer.name}`).fill('Yes it is! Snell tomorrow?')
    await sellerPage.getByRole('button', { name: 'Send' }).click()
    await expect(sellerPage.getByRole('list', { name: `Messages with ${buyer.name}` })).toContainText(
      'Yes it is! Snell tomorrow?',
    )
  })

  test('reading the conversation clears the unread state', async () => {
    await sellerPage.goto('/messages')
    const row = sellerPage.getByRole('link', { name: new RegExp(buyer.name) })
    await expect(row).toBeVisible()
    await expect(row).not.toContainText('unread message')
  })

  test('buyer sees the seller reply without refreshing (polling)', async () => {
    // The conversation page polls about every 4 s.
    await expect(buyerPage.getByRole('list', { name: `Messages with ${seller.name}` })).toContainText(
      'Yes it is! Snell tomorrow?',
      { timeout: 15_000 },
    )
  })

  test('buyer makes a trade offer on the open-to-trades listing', async () => {
    await buyerPage.getByRole('link', { name: title }).click() // listing card in the chat header
    await buyerPage.getByRole('button', { name: 'Offer a trade' }).click()
    const dialog = buyerPage.getByRole('dialog', { name: 'Offer a trade' })
    await dialog.getByLabel('What are you offering?').fill('A mini fridge')
    await dialog.getByLabel('Add cash').fill('10')
    await dialog.getByRole('button', { name: 'Send offer' }).click()
    await expect(buyerPage).toHaveURL(/\/messages\/[0-9a-f-]{36}/)
    await expect(buyerPage.getByText('You offered a trade')).toBeVisible()
    await expect(buyerPage.getByText('A mini fridge')).toBeVisible()
    await expect(buyerPage.getByText('Waiting for an answer')).toBeVisible()
  })

  test('seller accepts the trade offer and the buyer sees it', async () => {
    await sellerPage.goto('/messages')
    await sellerPage.getByRole('link', { name: new RegExp(buyer.name) }).click()
    await expect(sellerPage.getByText(`${buyer.name} offered a trade`)).toBeVisible()
    await sellerPage.getByRole('button', { name: 'Accept' }).click()
    await sellerPage.getByRole('button', { name: 'Yes, accept' }).click()
    await expect(sellerPage.getByText('You accepted.')).toBeVisible()

    await expect(buyerPage.getByText(`${seller.name} accepted!`)).toBeVisible({ timeout: 15_000 })
  })

  test('seller marks the listing sold to the buyer', async () => {
    await sellerPage.goto('/dashboard')
    const row = sellerPage.getByRole('listitem').filter({ hasText: title }).filter({ has: sellerPage.getByLabel('Status') })
    // The accepted offer moved it to Pending.
    await expect(row.getByLabel('Status')).toHaveValue('pending')
    await row.getByLabel('Status').selectOption('sold')

    const dialog = sellerPage.getByRole('dialog', { name: 'Mark as sold' })
    // The buyer whose offer was accepted is preselected.
    await expect(dialog.getByRole('radio', { name: new RegExp(buyer.name) })).toBeChecked()
    await dialog.getByRole('button', { name: 'Mark as sold' }).click()

    await expect(row.getByLabel('Status')).toHaveValue('sold')
    await expect(row).toContainText(`Sold to ${buyer.name}`)
  })

  test('a sold listing is gone from Browse', async () => {
    await buyerPage.goto(`/browse?q=e2e${suffix}`)
    await expect(buyerPage.getByText(`No listings match`)).toBeVisible()
  })

  test('seller rates the buyer', async () => {
    await sellerPage.goto('/dashboard')
    const row = sellerPage.getByRole('listitem').filter({ hasText: title }).filter({ has: sellerPage.getByLabel('Status') })
    await row.getByRole('button', { name: 'Rate buyer' }).click()
    const dialog = sellerPage.getByRole('dialog', { name: `Rate ${buyer.name}` })
    await dialog.locator('label').filter({ hasText: '5 stars' }).click()
    await dialog.getByLabel('Add a comment').fill('Paid right away.')
    await dialog.getByRole('button', { name: 'Submit rating' }).click()
    await expect(row.getByText('You rated them.')).toBeVisible()
  })

  test('buyer is prompted to rate the seller and can', async () => {
    await buyerPage.goto('/messages')
    await buyerPage.getByRole('link', { name: new RegExp(seller.name) }).click()
    await expect(buyerPage.getByText(`You bought “${title}”`)).toBeVisible()
    await buyerPage.getByRole('button', { name: `Rate ${seller.name}` }).click()
    const dialog = buyerPage.getByRole('dialog', { name: `Rate ${seller.name}` })
    await dialog.locator('label').filter({ hasText: '4 stars' }).click()
    await dialog.getByRole('button', { name: 'Submit rating' }).click()
    await expect(buyerPage.getByText(`You rated ${seller.name} for this sale. Thanks!`)).toBeVisible()
  })
})

// Referenced so the fixture path is validated when this file loads.
void PHOTO
