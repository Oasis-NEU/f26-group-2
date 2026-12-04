import { useEffect } from 'react'
import { useLocation } from 'react-router'

// Links like /terms#prohibited open the page at that section. The router
// doesn't do this by itself.
export function useScrollToHash() {
  const { hash } = useLocation()

  useEffect(() => {
    if (!hash) return
    const target = document.getElementById(decodeURIComponent(hash.slice(1)))
    if (target) target.scrollIntoView({ block: 'start' })
  }, [hash])
}
