// KAN-57: the intro flyover video on the landing page, shown once per browser.

const SEEN_KEY = 'hx:introSeen'

export const INTRO_VIDEO = '/intro/husky-exchange-intro.mp4'
export const INTRO_POSTER = '/intro/husky-exchange-intro-poster.jpg'

// The video's own blur-out starts at 14.6 s (see the flyover's timing). The
// hand-off to the real page starts a little into it, so both are blurred.
export const INTRO_HANDOFF_AT = 14.8

// Show it on a first visit only, and never to people who asked for less
// motion or less data. Storage can be blocked (private mode), so failures
// count as "already seen" rather than replaying the video every time.
export function shouldShowIntro() {
  if (typeof window === 'undefined') return false
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
  if (navigator.connection?.saveData) return false
  try {
    return window.localStorage.getItem(SEEN_KEY) !== '1'
  } catch {
    return false
  }
}

export function markIntroSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, '1')
  } catch {
    // Storage unavailable: nothing to remember, and shouldShowIntro() skips it.
  }
}
