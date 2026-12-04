import { useEffect } from 'react'
import { useLocation } from 'react-router'

// Links like /terms#prohibited or /#how-it-works open the page at that
// section. The router doesn't do this by itself.
//   * `key` changes on every navigation, so clicking the same link again
//     (after scrolling away) scrolls back to the section.
//   * `trigger`: pass something that changes when content above the section
//     finishes loading (e.g. a load state), so the scroll lands in the right
//     place after the layout shifts.
export function useScrollToHash(trigger) {
  const { hash, key } = useLocation()

  useEffect(() => {
    if (!hash) return
    const target = document.getElementById(decodeURIComponent(hash.slice(1)))
    if (target) target.scrollIntoView({ block: 'start' })
  }, [hash, key, trigger])
}
