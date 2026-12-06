import { useEffect, useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { fetchIsBlocked } from '../data/blocks'

/**
 * Whether the signed-in member has blocked `otherId` (KAN-59).
 * Returns [blocked, setBlocked]; blocked is null while loading or without an id.
 */
export function useBlock(otherId) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  // { key, blocked }: a result for a different person doesn't count.
  const [state, setState] = useState({ key: null, blocked: null })
  const key = userId && otherId ? `${userId}:${otherId}` : null

  useEffect(() => {
    if (!key) return undefined
    let ignore = false
    fetchIsBlocked(userId, otherId)
      .then((blocked) => {
        if (!ignore) setState({ key, blocked })
      })
      .catch((error) => console.error(error))
    return () => {
      ignore = true
    }
  }, [key, userId, otherId])

  const blocked = state.key === key ? state.blocked : null
  return [blocked, (value) => setState({ key, blocked: value })]
}
