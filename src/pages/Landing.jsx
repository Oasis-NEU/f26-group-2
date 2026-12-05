import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import IntroVideo from '../components/IntroVideo'
import ListingCard from '../components/ListingCard'
import ListingSlideshow from '../components/ListingSlideshow'
import Nav from '../components/Nav'
import SearchBar from '../components/SearchBar'
import { useScrollToHash } from '../hooks/useScrollToHash'
import { fetchListings } from '../data/listings'
import { shouldShowIntro } from '../utils/intro'
import './Landing.css'

// "Recently listed" is one row: 4 cards are rendered and Landing.css hides the
// ones that would wrap (2 show on phones, 3 on tablets, 4 on desktop).
const RECENT_COUNT = 4

// Must be real categories (see CATEGORIES in sampleListings.js) so the links find listings.
const HERO_CATEGORIES = ['Textbooks', 'Furniture', 'Electronics', 'Tickets', 'Dorm essentials']

const STEPS = [
  {
    title: 'Sign up with your school email',
    body: 'Accounts use an @northeastern.edu address, so everyone here is part of the community.',
  },
  {
    title: 'Post or browse listings',
    body: 'Add photos, a price and how you want to be paid. Or mark it open to trade.',
  },
  {
    title: 'Message and meet up',
    body: 'Chat in the app and meet somewhere on campus to make the exchange.',
  },
]

function Landing() {
  // KAN-57 intro video on a first visit: 'playing' (page blurred underneath),
  // then 'revealing' (page sharpens while the video fades), then 'off'.
  const [intro, setIntro] = useState(() => (shouldShowIntro() ? 'playing' : 'off'))
  const [revealMs, setRevealMs] = useState(0)
  // Newest active listings, shared by the slideshow and "Recently listed".
  const [listings, setListings] = useState([])
  // 'loading' | 'ready' | 'error'
  const [loadState, setLoadState] = useState('loading')
  // "How it works" in the nav links to /#how-it-works. Re-scroll once the
  // listings above it have loaded and pushed it down.
  useScrollToHash(loadState)

  useEffect(() => {
    let ignore = false
    fetchListings()
      .then((rows) => {
        if (ignore) return
        setListings(rows)
        setLoadState('ready')
      })
      .catch((error) => {
        console.error(error)
        if (!ignore) setLoadState('error')
      })
    return () => {
      ignore = true
    }
  }, [])

  let recent
  if (loadState === 'loading') {
    recent = <p className="recent__status">Loading listings…</p>
  } else if (loadState === 'error') {
    recent = <p className="recent__status">Couldn’t load listings. Refresh the page to try again.</p>
  } else if (!listings.length) {
    recent = <p className="recent__status">No listings yet. Sign up and be the first to post one.</p>
  } else {
    recent = (
      <div className="listing-grid recent__grid">
        {listings.slice(0, RECENT_COUNT).map((listing) => (
          <ListingCard key={listing.id} listing={listing} />
        ))}
      </div>
    )
  }

  return (
    <>
      {intro !== 'off' && (
        <IntroVideo
          onLeave={(ms) => {
            setRevealMs(ms)
            setIntro('revealing')
          }}
          onDone={() => setIntro('off')}
        />
      )}

      <div
        className={intro === 'off' ? undefined : `landing--intro landing--${intro}`}
        style={intro === 'revealing' ? { transitionDuration: `${revealMs}ms` } : undefined}
      >
      <Nav variant="public" />

      <main>
        <section className="hero">
          <div className="container hero__inner">
            <div className="hero__text">
              <h1 className="hero__title">
                Find what you need,
                <br />
                from people on campus.
              </h1>
              <p className="hero__lede">
                Textbooks, furniture, electronics and more from people at Northeastern. Sign up with
                your school email to buy or sell.
              </p>
              <SearchBar size="large" />
              <div className="hero__chips">
                {HERO_CATEGORIES.map((category) => (
                  <Link
                    key={category}
                    className="chip"
                    to={`/browse?category=${encodeURIComponent(category)}`}
                  >
                    {category}
                  </Link>
                ))}
              </div>
            </div>
            <ListingSlideshow listings={listings} />
          </div>
        </section>

        <section className="recent">
          <div className="container">
            <div className="section-head">
              <div>
                <h2 className="section-title">Recently listed</h2>
                <p className="section-subtitle">New items from students near you</p>
              </div>
              <Link className="section-link" to="/browse">
                See all →
              </Link>
            </div>
            {recent}
          </div>
        </section>

        <section className="how" id="how-it-works">
          <div className="container">
            <h2 className="section-title">How it works</h2>
            <ol className="how__steps">
              {STEPS.map((step, index) => (
                <li key={step.title} className="how__step">
                  <span className="how__number">{index + 1}</span>
                  <h3 className="how__title">{step.title}</h3>
                  <p className="how__body">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="sell-cta">
          <div className="container">
            <div className="sell-cta__card">
              <div>
                <h2 className="sell-cta__title">Have something to sell?</h2>
                <p className="sell-cta__body">Post a listing in a couple of minutes. No fees.</p>
              </div>
              <Link className="btn btn--primary" to="/sell">
                List an item
              </Link>
            </div>
          </div>
        </section>
      </main>
      </div>
    </>
  )
}

export default Landing
