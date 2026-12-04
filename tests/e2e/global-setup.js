import { isLocalUrl, loadE2eEnv } from './env.js'

// Safety net: refuse to run anything unless Supabase is the local stack, and
// it is actually up.
export default async function globalSetup() {
  const env = loadE2eEnv()
  const url = env.VITE_SUPABASE_URL
  if (!isLocalUrl(url)) {
    throw new Error('Refusing to run e2e tests: VITE_SUPABASE_URL in .env.e2e.local is not a local address.')
  }
  if (!env.VITE_SUPABASE_PUBLISHABLE_KEY || !env.E2E_SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('.env.e2e.local needs VITE_SUPABASE_PUBLISHABLE_KEY and E2E_SUPABASE_SERVICE_ROLE_KEY.')
  }
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY } })
    if (!res.ok) throw new Error(String(res.status))
  } catch {
    throw new Error('Local Supabase is not reachable. Start it with `npx supabase start`.')
  }
}
