import { useEffect, useState } from 'react'

import { ADMIN_CHANGED_EVENT, fetchAdminCounts } from '../data/admin'

// How often to check while the tab is open.
const CHECK_MS = 30000

// Remembered between pages (each page renders its own Nav), so the dot
// doesn't blink off on every page change.
let lastKnown = 0

/**
 * For admins: how many open reports, unanswered contact messages, and
 * listings in review there are, for the red dot on "Admin". Pass enabled=false for everyone else (no
 * requests). Checks on load, every 30 seconds while the tab is visible, when
 * the tab comes back into focus, and right after an admin closes something.
 */
export function useAdminAlerts(enabled) {
  const [waiting, setWaiting] = useState(enabled ? lastKnown : 0)

  useEffect(() => {
    if (!enabled) return undefined
    let ignore = false

    async function check() {
      if (document.visibilityState === 'hidden') return
      try {
        const counts = await fetchAdminCounts()
        lastKnown = counts.openReports + counts.openMessages + counts.inReview
        if (!ignore) setWaiting(lastKnown)
      } catch (error) {
        console.error(error)
      }
    }

    check()
    const timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener(ADMIN_CHANGED_EVENT, check)
    return () => {
      ignore = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener(ADMIN_CHANGED_EVENT, check)
    }
  }, [enabled])

  return enabled ? waiting : 0
}
