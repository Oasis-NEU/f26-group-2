import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import { fetchListings } from '../data/listings'
import './ListingSlideshow.css'

const MAX_SLIDES = 8
const AUTO_ADVANCE_MS = 5000

function formatPrice(cents) {
  if (cents === 0) return 'Free'
  if (cents == null) return 'Trade only'
  return `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

// Landing-page slideshow of the newest listings that have a photo. Arrows (or
// the ← → keys) move between slides; it also advances on its own every few
// seconds, pausing while hovered or focused, when paused, or when the visitor
// prefers reduced motion. Hidden if there's nothing to show.
function ListingSlideshow() {
  const { session } = useAuth()
  const [slides, setSlides] = useState([])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(() => prefersReducedMotion())
  const [hovering, setHovering] = useState(false)

  useEffect(() => {
    let ignore = false
    fetchListings()
      .then((rows) => {
        if (!ignore) setSlides(rows.filter((listing) => listing.image_url).slice(0, MAX_SLIDES))
      })
      .catch((error) => console.error(error))
    return () => {
      ignore = true
    }
  }, [])

  const count = slides.length

  useEffect(() => {
    if (count < 2 || paused || hovering) return
    const timer = setInterval(() => setIndex((current) => (current + 1) % count), AUTO_ADVANCE_MS)
    return () => clearInterval(timer)
  }, [count, paused, hovering])

  if (!count) return null

  const go = (step) => setIndex((current) => (current + step + count) % count)
  const listing = slides[index]
  // Details are members-only, so logged-out visitors go to log in instead.
  const to = session ? `/listings/${listing.id}` : '/login'
  const meta = [listing.condition, listing.location_label, listing.posted_ago].filter(Boolean).join(' · ')

  function handleKeyDown(event) {
    if (event.key === 'ArrowLeft') go(-1)
    if (event.key === 'ArrowRight') go(1)
  }

  return (
    <section
      className="slideshow"
      aria-roledescription="carousel"
      aria-label="New listings"
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHovering(false)
      }}
    >
      <div className="slideshow__frame">
        <Link
          key={listing.id}
          className="slideshow__slide"
          to={to}
          aria-roledescription="slide"
          aria-label={`${index + 1} of ${count}: ${listing.title}, ${formatPrice(listing.price_cents)}`}
        >
          <img className="slideshow__img" src={listing.image_url} alt="" />
          <div className="slideshow__caption">
            <p className="slideshow__price">{formatPrice(listing.price_cents)}</p>
            <p className="slideshow__title">{listing.title}</p>
            {meta && <p className="slideshow__meta">{meta}</p>}
          </div>
        </Link>

        {count > 1 && (
          // Same size as the photo, so the arrows stay centered on it.
          <div className="slideshow__arrows">
            <button className="slideshow__arrow" type="button" aria-label="Previous listing" onClick={() => go(-1)}>
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button className="slideshow__arrow" type="button" aria-label="Next listing" onClick={() => go(1)}>
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {count > 1 && (
        <div className="slideshow__controls">
          <div className="slideshow__dots">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                className={`slideshow__dot${i === index ? ' slideshow__dot--active' : ''}`}
                type="button"
                aria-label={`Show listing ${i + 1} of ${count}`}
                aria-current={i === index ? 'true' : undefined}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <button
            className="slideshow__pause"
            type="button"
            aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
          </button>
        </div>
      )}
    </section>
  )
}

export default ListingSlideshow
