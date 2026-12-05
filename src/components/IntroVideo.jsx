import { useEffect, useRef, useState } from 'react'

import { INTRO_HANDOFF_AT, INTRO_POSTER, INTRO_VIDEO, markIntroSeen } from '../utils/intro'
import './IntroVideo.css'

// How long the hand-off takes: the full one at the end of the video, and a
// quicker one when the visitor skips or the video can't play.
const HANDOFF_MS = 900
const SKIP_MS = 450
// Give up if the video hasn't started playing by then (slow connection).
const START_TIMEOUT_MS = 4000

// KAN-57: full-screen intro played over the landing page on a first visit.
// The landing page renders underneath, blurred (see Landing.css). When the
// video blurs out at its end, this fades away while the page sharpens from
// the same blur. onLeave(ms) starts that hand-off; onDone() runs once it's over.
function IntroVideo({ onLeave, onDone }) {
  const videoRef = useRef(null)
  const skipRef = useRef(null)
  const leavingRef = useRef(false)
  // The effect's leave(), so the Skip button can call it too.
  const leaveRef = useRef(() => {})
  const [leaving, setLeaving] = useState(null) // null, or the fade length in ms

  // Latest callbacks, kept in refs so the setup below runs once: the landing
  // page re-renders while the video plays (its listings load), and re-running
  // the setup would restart the video.
  const onLeaveRef = useRef(onLeave)
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onLeaveRef.current = onLeave
    onDoneRef.current = onDone
  })

  useEffect(() => {
    markIntroSeen()
    const video = videoRef.current
    let started = false
    let raf = 0
    let doneTimer = 0

    function leave(ms) {
      if (leavingRef.current) return
      leavingRef.current = true
      setLeaving(ms)
      onLeaveRef.current(ms)
      doneTimer = window.setTimeout(() => onDoneRef.current(), ms)
    }
    leaveRef.current = leave

    // Watch the clock rather than waiting for "ended", so the hand-off starts
    // during the video's own blur instead of after it goes dark.
    function watch() {
      if (video.currentTime >= INTRO_HANDOFF_AT) return leave(HANDOFF_MS)
      raf = requestAnimationFrame(watch)
    }

    const onPlaying = () => {
      started = true
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(watch)
    }
    const onEnded = () => leave(HANDOFF_MS)
    const onError = () => leave(SKIP_MS)
    const onKey = (event) => {
      if (event.key === 'Escape') leave(SKIP_MS)
    }

    video.addEventListener('playing', onPlaying)
    video.addEventListener('ended', onEnded)
    video.addEventListener('error', onError)
    window.addEventListener('keydown', onKey)
    // Autoplay can be refused (some browsers, low-power mode): show the page instead.
    video.play().catch(() => leave(SKIP_MS))
    const startTimer = window.setTimeout(() => {
      if (!started) leave(SKIP_MS)
    }, START_TIMEOUT_MS)

    // The page underneath shouldn't scroll while the intro covers it.
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    skipRef.current?.focus({ preventScroll: true })

    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(startTimer)
      window.clearTimeout(doneTimer)
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('ended', onEnded)
      video.removeEventListener('error', onError)
      window.removeEventListener('keydown', onKey)
      root.style.overflow = overflow
    }
  }, [])

  return (
    <div
      className={`intro${leaving ? ' intro--leaving' : ''}`}
      style={leaving ? { transitionDuration: `${leaving}ms` } : undefined}
      role="dialog"
      aria-modal="true"
      aria-label="Husky Exchange intro video"
    >
      <video
        ref={videoRef}
        className="intro__video"
        src={INTRO_VIDEO}
        poster={INTRO_POSTER}
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <button ref={skipRef} className="intro__skip" type="button" onClick={() => leaveRef.current(SKIP_MS)}>
        Skip intro
      </button>
    </div>
  )
}

export default IntroVideo
