import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Heart } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/AuthContext'
import EmptyState from '../components/EmptyState'
import ListingCard from '../components/ListingCard'
import Nav from '../components/Nav'
import { fetchSavedListings, unsaveListings } from '../data/saved'
import { useSavedListings } from '../hooks/useSavedListings'
import './Saved.css'

// KAN-58: listings the member has saved with the heart, most recent first.
function Saved() {
  const { user } = useAuth()
  const { ready, savedIds, forget } = useSavedListings()
  const [listings, setListings] = useState([])
  // Saved listings that went pending or sold, which buyers can't open any more.
  const [hiddenIds, setHiddenIds] = useState([])
  // 'loading' | 'ready' | 'error'
  const [loadState, setLoadState] = useState('loading')

  useEffect(() => {
    let ignore = false
    fetchSavedListings(user.id)
      .then((result) => {
        if (ignore) return
        setListings(result.listings)
        setHiddenIds(result.hiddenIds)
        setLoadState('ready')
      })
      .catch((error) => {
        console.error(error)
        if (!ignore) setLoadState('error')
      })
    return () => {
      ignore = true
    }
  }, [user.id])

  async function clearHidden() {
    try {
      await unsaveListings(user.id, hiddenIds)
      forget(hiddenIds)
      setHiddenIds([])
    } catch (error) {
      console.error(error)
      toast.error('Couldn’t remove them. Try again.')
    }
  }

  // Unsaving with a heart here takes the card off the page right away.
  const shown = ready ? listings.filter((listing) => savedIds.has(listing.id)) : listings

  let content
  if (loadState === 'loading') {
    content = <p className="saved__muted" role="status">Loading saved listings…</p>
  } else if (loadState === 'error') {
    content = (
      <p className="saved__muted" role="alert">
        Couldn’t load your saved listings. Refresh the page to try again.
      </p>
    )
  } else if (!shown.length) {
    content = (
      <EmptyState
        icon={Heart}
        title="Nothing saved yet."
        description="Tap the heart on a listing to keep it here for later."
        action={
          <Link className="btn btn--primary" to="/browse">
            Browse listings
          </Link>
        }
      />
    )
  } else {
    content = (
      <div className="listing-grid">
        {shown.map((listing) => (
          <ListingCard key={listing.id} listing={listing} />
        ))}
      </div>
    )
  }

  return (
    <>
      <Nav variant="app" />

      <main className="container saved">
        <header className="saved__header">
          <h1 className="saved__title">Saved</h1>
          {loadState === 'ready' && shown.length > 0 && (
            <p className="saved__muted">
              {shown.length} {shown.length === 1 ? 'listing' : 'listings'}
            </p>
          )}
        </header>

        {hiddenIds.length > 0 && (
          <div className="saved__notice">
            <p>
              {hiddenIds.length === 1
                ? '1 saved listing was sold or put on hold, so it’s no longer shown.'
                : `${hiddenIds.length} saved listings were sold or put on hold, so they’re no longer shown.`}
            </p>
            <button className="saved__clear" type="button" onClick={clearHidden}>
              Remove from saved
            </button>
          </div>
        )}

        {content}
      </main>
    </>
  )
}

export default Saved
