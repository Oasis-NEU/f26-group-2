import { expect, test } from '@playwright/test'

import { createUser, logIn, seedListing, uniqueSuffix } from './helpers.js'

// KAN-58: save a listing with the heart, find it on /saved, unsave it from the
// listing page. Fresh seller and buyer per run.
test.describe.serial('saved listings', () => {
  const title = `Desk lamp e2e${uniqueSuffix()}`
  let seller, buyer, listingId, sellerPage, buyerPage, sellerContext, buyerContext

  test.beforeAll(async ({ browser }) => {
    seller = await createUser('seller')
    buyer = await createUser('buyer')
    listingId = await seedListing(seller, { title })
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

  test('sellers get no heart on their own listing', async () => {
    await expect(sellerPage.getByRole('link', { name: new RegExp(title) }).first()).toBeVisible()
    await expect(sellerPage.getByRole('button', { name: `Save ${title}` })).toHaveCount(0)
    await sellerPage.goto(`/listings/${listingId}`)
    await expect(sellerPage.getByRole('heading', { name: title })).toBeVisible()
    await expect(sellerPage.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
  })

  test('a buyer saves it from the card on Browse', async () => {
    const heart = buyerPage.getByRole('button', { name: `Save ${title}` })
    await expect(heart).toHaveAttribute('aria-pressed', 'false')
    await heart.click()
    await expect(heart).toHaveAttribute('aria-pressed', 'true')
    // The toast means the database has the save.
    await expect(buyerPage.getByText('Saved.', { exact: true })).toBeVisible()
  })

  test('it shows on the Saved page and stays saved after a reload', async () => {
    await buyerPage.getByRole('link', { name: 'Saved', exact: true }).click()
    await expect(buyerPage).toHaveURL(/\/saved$/)
    await expect(buyerPage.getByRole('heading', { name: 'Saved', exact: true })).toBeVisible()
    await buyerPage.reload()
    await expect(buyerPage.getByRole('button', { name: `Save ${title}` })).toHaveAttribute('aria-pressed', 'true')
  })

  test('only the buyer sees it as saved', async () => {
    await sellerPage.goto('/saved')
    await expect(sellerPage.getByText('Nothing saved yet.')).toBeVisible()
  })

  test('unsaving on the listing page empties the Saved page', async () => {
    await buyerPage.goto(`/listings/${listingId}`)
    const save = buyerPage.getByRole('button', { name: 'Saved', exact: true })
    await expect(save).toHaveAttribute('aria-pressed', 'true')
    await save.click()
    await expect(buyerPage.getByRole('button', { name: 'Save', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await expect(buyerPage.getByText('Removed from saved.')).toBeVisible()

    await buyerPage.goto('/saved')
    await expect(buyerPage.getByText('Nothing saved yet.')).toBeVisible()
  })
})
