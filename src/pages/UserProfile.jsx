import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { BadgeCheck, PackageOpen } from 'lucide-react'

import { useAuth } from '../auth/AuthContext'
import BlockButton from '../components/BlockButton'
import EmptyState from '../components/EmptyState'
import ListingCard from '../components/ListingCard'
import Nav from '../components/Nav'
import ReportButton from '../components/ReportButton'
import ReviewsSummary from '../components/ReviewsSummary'
import { fetchSellerListings } from '../data/listings'
import { fetchPublicProfile } from '../data/profile'
import { useBlock } from '../hooks/useBlock'
import { getInitials } from '../utils/initials'
import './UserProfile.css'

const AFFILIATION_LABELS = { student: 'Student', alum: 'Alum' }

function memberSince(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

function ProfileView({ id }) {
  const { user } = useAuth()
  // status: 'loading' | 'ready' | 'not-found' | 'error'
  const [page, setPage] = useState({ status: 'loading', profile: null, listings: [] })
  // Whether you've blocked this person (KAN-59). Not asked on your own profile.
  const [blocked, setBlocked] = useBlock(page.profile && page.profile.id !== user.id ? page.profile.id : null)

  useEffect(() => {
    let ignore = false
    Promise.all([fetchPublicProfile(id), fetchSellerListings(id)])
      .then(([profile, listings]) => {
        if (ignore) return
        if (!profile) setPage({ status: 'not-found', profile: null, listings: [] })
        else setPage({ status: 'ready', profile, listings })
      })
      .catch((error) => {
        console.error(error)
        if (!ignore) setPage({ status: 'error', profile: null, listings: [] })
      })
    return () => {
      ignore = true
    }
  }, [id])

  let content
  if (page.status === 'loading') {
    content = (
      <p className="user-page__muted" role="status">
        Loading profile…
      </p>
    )
  } else if (page.status === 'error') {
    content = (
      <p className="user-page__error" role="alert">
        Couldn’t load this profile. Refresh the page to try again.
      </p>
    )
  } else if (page.status === 'not-found') {
    content = (
      <section className="user-card user-page__notice">
        <h1 className="user-card__name">Profile not found</h1>
        <p className="user-page__muted">This account may have been deleted, or the link is wrong.</p>
        <Link className="btn btn--secondary" to="/browse">
          Browse listings
        </Link>
      </section>
    )
  } else {
    const { profile, listings } = page
    const isMe = profile.id === user.id
    const about = [
      AFFILIATION_LABELS[profile.affiliation],
      profile.grad_year && `Class of ${profile.grad_year}`,
      `Member since ${memberSince(profile.created_at)}`,
    ]
      .filter(Boolean)
      .join(' · ')

    content = (
      <>
        <section className="user-card" aria-labelledby="user-name">
          <div className="user-card__top">
            <span className="user-card__avatar" aria-hidden="true">
              {profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : getInitials(profile.display_name)}
            </span>
            <div className="user-card__who">
              <h1 className="user-card__name" id="user-name">
                {profile.display_name}
                <BadgeCheck className="user-card__badge" role="img" aria-label="Verified Northeastern email" />
              </h1>
              <p className="user-page__muted">{about}</p>
            </div>
          </div>

          {profile.bio ? (
            <p className="user-card__bio">{profile.bio}</p>
          ) : (
            <p className="user-page__muted">
              {isMe ? 'Add a short “About you” so buyers know who they’re meeting.' : 'No description yet.'}
            </p>
          )}

          {profile.status !== 'active' && (
            <p className="user-page__warning">This account is suspended, so it can’t buy, sell, or message.</p>
          )}

          {blocked && (
            <p className="user-page__warning">
              You blocked {profile.display_name}. Neither of you can message the other.
            </p>
          )}

          {!isMe && (
            <div className="user-card__actions">
              <ReportButton targetType="user" targetId={profile.id} label={`Report ${profile.display_name}`} />
              <BlockButton
                otherId={profile.id}
                name={profile.display_name}
                blocked={blocked}
                onChange={setBlocked}
              />
            </div>
          )}

          {isMe && (
            <div className="user-card__mine">
              <p className="user-page__muted">This is how other students see your profile.</p>
              <Link className="btn btn--secondary" to="/profile">
                Edit profile
              </Link>
            </div>
          )}
        </section>

        <section className="user-card" aria-labelledby="user-ratings-heading">
          <h2 className="user-card__title" id="user-ratings-heading">
            Ratings
          </h2>
          <ReviewsSummary
            userId={profile.id}
            limit={10}
            emptyText={
              isMe
                ? 'No ratings yet. After a sale, you and the other person can rate each other.'
                : `No ratings yet. ${profile.display_name} hasn’t finished a sale here.`
            }
          />
        </section>

        <section className="user-page__listings" aria-labelledby="user-listings-heading">
          <h2 className="user-card__title" id="user-listings-heading">
            {isMe ? 'Your listings' : 'Listings'} <span className="user-page__count">({listings.length})</span>
          </h2>
          {listings.length > 0 && (
            <Link className="user-page__browse" to={`/browse?seller=${profile.id}`}>
              Search and filter these on Browse
            </Link>
          )}
          {listings.length ? (
            <div className="listing-grid">
              {listings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} showSave={!isMe} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={PackageOpen}
              title="Nothing for sale right now."
              description={isMe ? 'Your active listings show up here.' : 'Check back later.'}
              action={
                isMe ? (
                  <Link className="btn btn--primary" to="/sell">
                    Sell an item
                  </Link>
                ) : null
              }
            />
          )}
        </section>
      </>
    )
  }

  return (
    <>
      <Nav variant="app" />
      <main className="container user-page">{content}</main>
    </>
  )
}

// /users/:id: someone's public profile. Their photo, name, status, about,
// ratings, and what they're selling right now. Members only. Keyed by id so
// going from one profile to another starts fresh.
function UserProfile() {
  const { id } = useParams()
  return <ProfileView key={id} id={id} />
}

export default UserProfile
