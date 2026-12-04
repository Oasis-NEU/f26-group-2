import path from 'node:path'

import { createClient } from '@supabase/supabase-js'
import { expect } from '@playwright/test'

import { isLocalUrl, loadE2eEnv } from './env.js'

const env = loadE2eEnv()
if (!isLocalUrl(env.VITE_SUPABASE_URL)) throw new Error('e2e tests must use a local Supabase.')

export const PHOTO = path.resolve(import.meta.dirname, 'fixtures/photo.jpg')
export const PASSWORD = 'e2e-password-123'

// Short lowercase suffix that makes titles and emails unique per run.
export function uniqueSuffix() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

function client(key) {
  return createClient(env.VITE_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** Creates a confirmed user in the local Supabase (admin API). */
export async function createUser(label) {
  const suffix = uniqueSuffix()
  const email = `e2e-${label}-${suffix}@northeastern.edu`
  const name = `E2E ${label[0].toUpperCase()}${label.slice(1)} ${suffix}`
  const admin = client(env.E2E_SUPABASE_SERVICE_ROLE_KEY)
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: name, terms_accepted_at: new Date().toISOString() },
  })
  if (error) throw error
  return { id: data.user.id, email, name, password: PASSWORD }
}

/** Logs in through the real Log in form and waits for Browse. */
export async function logIn(page, user) {
  await page.goto('/login')
  await page.getByLabel('Northeastern email').fill(user.email)
  await page.getByLabel('Password').fill(user.password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/browse/)
}

/**
 * Posts a listing straight through the API as `user` (photo included), for
 * tests that need a listing but aren't about posting one.
 * Returns the listing id.
 */
export async function seedListing(user, fields = {}) {
  const supabase = client(env.VITE_SUPABASE_PUBLISHABLE_KEY)
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: user.email, password: user.password })
  if (signInError) throw signInError

  const { data: listing, error } = await supabase
    .from('listings')
    .insert({
      seller_id: user.id,
      title: `Seeded item ${uniqueSuffix()}`,
      description: 'Created by the e2e tests.',
      category: 'furniture',
      condition: 'good',
      price_cents: 2500,
      is_free: false,
      open_to_trade: false,
      payment_methods: ['cash'],
      campus_area: 'Snell Library',
      ...fields,
    })
    .select('id')
    .single()
  if (error) throw error

  const { default: fs } = await import('node:fs')
  const file = `${user.id}/${listing.id}/0.jpg`
  const upload = await supabase.storage
    .from('listing-images')
    .upload(file, fs.readFileSync(PHOTO), { contentType: 'image/jpeg' })
  if (upload.error) throw upload.error
  const url = supabase.storage.from('listing-images').getPublicUrl(file).data.publicUrl
  const { error: imageError } = await supabase
    .from('listing_images')
    .insert({ listing_id: listing.id, url, position: 0, alt_text: 'Test photo' })
  if (imageError) throw imageError
  return listing.id
}

/**
 * Fills and submits the Sell form. `listing` keys: title, description, price,
 * category, condition, size, eventDate, payments (array), pickup, photo (default true).
 */
export async function fillSellForm(page, listing, { submit = true } = {}) {
  const l = {
    description: 'Created by the e2e tests.',
    price: '25',
    payments: ['Cash'],
    pickup: 'Snell Library',
    photo: true,
    ...listing,
  }
  await page.goto('/sell')
  if (l.photo) await page.getByLabel(/Add photos/).setInputFiles(PHOTO)
  await page.getByLabel('Title').fill(l.title)
  await page.getByLabel('Description').fill(l.description)
  await page.getByLabel('Category').selectOption(l.category)
  if (l.size) await page.getByLabel('Size').fill(l.size)
  if (l.eventDate) await page.getByLabel('Event date').fill(l.eventDate)
  if (l.condition) await page.getByRole('radio', { name: l.condition, exact: true }).check()
  await page.getByRole('textbox', { name: 'Price' }).fill(l.price)
  for (const method of l.payments) await page.getByRole('checkbox', { name: method, exact: true }).check()
  await page.getByLabel('Pickup spot').selectOption(l.pickup)
  if (submit) await page.getByRole('button', { name: 'Post listing' }).click()
}

/** Date as YYYY-MM-DD, `days` from today, in the browser-local zone (matches the app's min date). */
export function dateInDays(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}
