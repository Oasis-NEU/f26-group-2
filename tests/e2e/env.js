import fs from 'node:fs'
import path from 'node:path'

// Reads .env.e2e.local (local Supabase URL and keys). Values are never logged.
export function loadE2eEnv() {
  const file = path.resolve(import.meta.dirname, '../../.env.e2e.local')
  if (!fs.existsSync(file)) {
    throw new Error(
      '.env.e2e.local is missing. Run `npx supabase start`, then see tests/e2e/README.md (or the setup notes) to create it from `npx supabase status -o env`.',
    )
  }
  const env = {}
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, '')
  }
  return env
}

export function isLocalUrl(url) {
  try {
    const { hostname } = new URL(url)
    return hostname === '127.0.0.1' || hostname === 'localhost'
  } catch {
    return false
  }
}
