import { expect, test } from '@playwright/test'

import { createUser, logIn, seedListing } from './helpers.js'

// KAN-59: blocking from a conversation and a profile, unblocking from Profile.
// Fresh seller and buyer per run; the seller has two listings.
test.describe.serial('blocking', () => {
  let seller, buyer, listingA, listingB, conversationUrl, sellerPage, buyerPage, sellerContext, buyerContext

  test.beforeAll(async ({ browser }) => {
    seller = await createUser('seller')
    buyer = await createUser('buyer')
    listingA = await seedListing(seller)
    listingB = await seedListing(seller)
    sellerContext = await browser.newContext()
    buyerContext = await browser.newContext()
    sellerPage = await sellerContext.newPage()
    buyerPage = await buyerContext.newPage()
    await logIn(sellerPage, seller)
    await logIn(buyerPage, buyer)

    // The buyer starts a conversation about listing A.
    await buyerPage.goto(`/messages/new/${listingA}`)
    await buyerPage.getByLabel(/^Message /).fill('Hi! Is this still available?')
    await buyerPage.getByRole('button', { name: 'Send' }).click()
    await expect(buyerPage).toHaveURL(/\/messages\/[0-9a-f-]{36}$/)
    conversationUrl = new URL(buyerPage.url()).pathname
  })

  test.afterAll(async () => {
    await sellerContext?.close()
    await buyerContext?.close()
  })

  test('the seller blocks the buyer from the conversation; past messages stay', async () => {
    await sellerPage.goto(conversationUrl)
    await sellerPage.getByRole('button', { name: `Block ${buyer.name}` }).click()
    await expect(sellerPage.getByRole('heading', { name: `Block ${buyer.name}?` })).toBeVisible()
    await sellerPage.getByRole('button', { name: 'Block', exact: true }).click()

    await expect(sellerPage.getByText(`You blocked ${buyer.name}.`, { exact: false }).first()).toBeVisible()
    await expect(sellerPage.getByLabel(`Message ${buyer.name}`)).toHaveCount(0)
    await expect(sellerPage.getByText('Hi! Is this still available?')).toBeVisible()
  })

  test('the buyer gets a note instead of an error when sending', async () => {
    await buyerPage.goto(conversationUrl)
    await buyerPage.getByLabel(`Message ${seller.name}`).fill('Hello?')
    await buyerPage.getByRole('button', { name: 'Send' }).click()
    await expect(buyerPage.getByText(`You can’t message ${seller.name} right now.`)).toBeVisible()
  })

  test('the buyer can’t start a new conversation on another of the seller’s listings', async () => {
    await buyerPage.goto(`/messages/new/${listingB}`)
    await buyerPage.getByLabel(/^Message /).fill('What about this one?')
    await buyerPage.getByRole('button', { name: 'Send' }).click()
    await expect(buyerPage.getByText(`You can’t message ${seller.name} right now.`)).toBeVisible()
    await expect(buyerPage).toHaveURL(new RegExp(`/messages/new/${listingB}$`))

    // No empty conversation was left behind.
    await buyerPage.goto('/messages')
    await expect(buyerPage.getByRole('list', { name: 'Conversations' }).getByRole('listitem')).toHaveCount(1)
  })

  test('the seller unblocks from Profile and messaging works again', async () => {
    await sellerPage.goto('/profile')
    const blocked = sellerPage.getByRole('list', { name: 'Blocked people' })
    await expect(blocked.getByText(buyer.name)).toBeVisible()
    await sellerPage.getByRole('button', { name: `Unblock ${buyer.name}` }).click()
    await expect(sellerPage.getByText('You haven’t blocked anyone.')).toBeVisible()

    await buyerPage.goto(conversationUrl)
    await buyerPage.getByLabel(`Message ${seller.name}`).fill('Back again')
    await buyerPage.getByRole('button', { name: 'Send' }).click()
    await expect(buyerPage.locator('.bubble', { hasText: 'Back again' })).toBeVisible()
  })

  test('blocking and unblocking from a public profile', async () => {
    await buyerPage.goto(`/users/${seller.id}`)
    await buyerPage.getByRole('button', { name: `Block ${seller.name}` }).click()
    await buyerPage.getByRole('button', { name: 'Block', exact: true }).click()
    await expect(buyerPage.getByText(`You blocked ${seller.name}. Neither of you can message the other.`)).toBeVisible()

    await buyerPage.getByRole('button', { name: `Unblock ${seller.name}` }).click()
    await expect(buyerPage.getByRole('button', { name: `Block ${seller.name}` })).toBeVisible()
  })
})
