import { useEffect, useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { fetchMyAccount } from '../data/admin'

// Remembered between pages (each page renders its own Nav).
let cached = { userId: null, account: null }

/**
 * The signed-in user's { role, status }, or null while loading or logged
 * out. Only for showing or hiding things: the database enforces who can do
 * what.
 */
export function useMyAccount() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [account, setAccount] = useState(cached.userId === userId ? cached.account : null)

  useEffect(() => {
    if (!userId) return undefined
    let ignore = false
    fetchMyAccount(userId)
      .then((found) => {
        cached = { userId, account: found }
        if (!ignore) setAccount(found)
      })
      .catch((error) => console.error(error))
    return () => {
      ignore = true
    }
  }, [userId])

  return userId ? account : null
}
