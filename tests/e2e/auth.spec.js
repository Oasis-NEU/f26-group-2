import { expect, test } from '@playwright/test'

import { PASSWORD, createUser, logIn, uniqueSuffix } from './helpers.js'

async function fillSignup(page, { name = 'E2E Signup', email, password = PASSWORD, confirm = password, agree = true }) {
  await page.goto('/signup')
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Northeastern email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(confirm)
  if (agree) await page.getByRole('checkbox', { name: /terms and conditions/ }).check()
  await page.getByRole('button', { name: 'Sign up' }).click()
}

test.describe('sign up and log in', () => {
  test('a new @northeastern.edu account can sign up and then log in', async ({ page, browser }) => {
    const email = `e2e-signup-${uniqueSuffix()}@northeastern.edu`
    await fillSignup(page, { email })
    // Local Supabase has email confirmation off, so the account exists at once.
    await expect(page.getByRole('alert')).toHaveCount(0)

    // A clean browser (no session from the sign-up) can log in with it.
    const context = await browser.newContext()
    const fresh = await context.newPage()
    await logIn(fresh, { email, password: PASSWORD })
    // Logged in: the nav shows the account menu (avatar).
    await expect(fresh.getByRole('button', { name: /^Account menu for / })).toBeVisible()
    await context.close()
  })

  test('a non-Northeastern email is rejected', async ({ page }) => {
    await fillSignup(page, { email: `someone-${uniqueSuffix()}@gmail.com` })
    await expect(page.getByRole('alert')).toHaveText('Use your Northeastern email to sign up.')
  })

  test('mismatched passwords are rejected', async ({ page }) => {
    await fillSignup(page, {
      email: `e2e-mismatch-${uniqueSuffix()}@northeastern.edu`,
      confirm: 'something-else-123',
    })
    await expect(page.getByRole('alert')).toHaveText("Passwords don't match.")
  })

  test('a wrong password shows an error on the log in form', async ({ page }) => {
    const user = await createUser('wrongpw')
    await page.goto('/login')
    await page.getByLabel('Northeastern email').fill(user.email)
    await page.getByLabel('Password').fill('not-the-password')
    await page.getByRole('button', { name: 'Log in' }).click()
    await expect(page.getByRole('alert')).toContainText(/invalid login credentials/i)
  })

  test('a logged-out visitor opening a listing link is sent to log in', async ({ page }) => {
    await page.goto('/listings/00000000-0000-4000-b000-000000000001')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByText('Log in with your Northeastern email to see this listing.')).toBeVisible()
  })
})
