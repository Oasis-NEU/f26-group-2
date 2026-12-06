import { expect, test } from '@playwright/test'

import { bostonToday } from '../../src/utils/eventDate.js'
import { createUser, logIn, seedListing, uniqueSuffix } from './helpers.js'

// KAN-62: tickets drop off Browse once their event date has passed (Boston
// time). The database won't take a ticket dated in the past, so this seeds
// tickets dated today and tomorrow, then moves the browser's clock a day
// ahead: "today's" ticket is then yesterday's.
const DAY_MS = 24 * 60 * 60 * 1000

function bostonDate(offsetDays) {
  return bostonToday(new Date(Date.now() + offsetDays * DAY_MS))
}

test.describe.serial('past-event tickets', () => {
  const suffix = uniqueSuffix()
  const endingTitle = `Concert ticket today e2e${suffix}`
  const upcomingTitle = `Concert ticket tomorrow e2e${suffix}`
  let seller, buyer, endingId

  const ticket = (title, eventDate) => ({
    title,
    category: 'tickets',
    condition: null,
    event_date: eventDate,
    campus_area: 'Online transfer',
  })

  test.beforeAll(async () => {
    seller = await createUser('seller')
    buyer = await createUser('buyer')
    endingId = await seedListing(seller, ticket(endingTitle, bostonDate(0)))
    await seedListing(seller, ticket(upcomingTitle, bostonDate(1)))
  })

  test('a ticket dated today still shows on Browse', async ({ page }) => {
    await page.goto('/browse')
    await expect(page.getByText(endingTitle)).toBeVisible()
    await expect(page.getByText(upcomingTitle)).toBeVisible()
  })

  test('the next day, logged-out visitors no longer see it on Browse or in search', async ({ page }) => {
    await page.clock.setFixedTime(new Date(Date.now() + DAY_MS))
    await page.goto('/browse')
    await expect(page.getByText(upcomingTitle)).toBeVisible()
    await expect(page.getByText(endingTitle)).toHaveCount(0)

    await page.goto(`/browse?q=${encodeURIComponent(`today e2e${suffix}`)}`)
    await expect(page.getByText(upcomingTitle)).toHaveCount(0)
    await expect(page.getByText(endingTitle)).toHaveCount(0)
  })

  test('members don’t see it either, and its page says the event has passed', async ({ page }) => {
    await logIn(page, buyer)
    await page.clock.setFixedTime(new Date(Date.now() + DAY_MS))
    await page.goto('/browse')
    await expect(page.getByText(upcomingTitle)).toBeVisible()
    await expect(page.getByText(endingTitle)).toHaveCount(0)

    await page.goto(`/listings/${endingId}`)
    await expect(page.getByText('This event has passed.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Message seller' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Go to messages' })).toBeVisible()
  })

  test('the seller sees it marked on their dashboard', async ({ page }) => {
    await logIn(page, seller)
    await page.clock.setFixedTime(new Date(Date.now() + DAY_MS))
    await page.goto('/dashboard')
    const ending = page.getByRole('listitem').filter({ hasText: endingTitle }).filter({ has: page.getByLabel('Status') })
    const upcoming = page.getByRole('listitem').filter({ hasText: upcomingTitle }).filter({ has: page.getByLabel('Status') })
    await expect(ending.getByText('Event passed')).toBeVisible()
    await expect(upcoming.getByText('Event passed')).toHaveCount(0)
  })
})
