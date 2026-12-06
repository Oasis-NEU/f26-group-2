import { useEffect, useState } from 'react'

import { NOTIFICATIONS_READ_EVENT, countUnreadNotifications } from '../data/notifications'

const CHECK_MS = 30000

// Remembered between pages so the dot doesn't blink on each page change.
let lastKnown = { userId: null, count: 0 }

/**
 * How many unread notifications the user has (e.g. a listing taken down),
 * for the red dot on "Dashboard". Checks on load, every 30 seconds while the
 * tab is visible, when the tab comes back, and right after some are read.
 */
export function useUnreadNotifications(userId) {
  const [count, setCount] = useState(lastKnown.userId === userId ? lastKnown.count : 0)

  useEffect(() => {
    if (!userId) return undefined
    let ignore = false

    async function check() {
      if (document.visibilityState === 'hidden') return
      try {
        const next = await countUnreadNotifications(userId)
        lastKnown = { userId, count: next }
        if (!ignore) setCount(next)
      } catch (error) {
        console.error(error)
      }
    }

    check()
    const timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener(NOTIFICATIONS_READ_EVENT, check)
    return () => {
      ignore = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, check)
    }
  }, [userId])

  return userId ? count : 0
}
