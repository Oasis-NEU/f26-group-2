import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { fetchReportContext } from '../data/admin'
import { formatMessageTime, priceLabel } from '../data/messages'
import { getInitials } from '../utils/initials'
import './ReportContext.css'

// Database enum → words: 'like_new' → 'Like new'.
function words(value) {
  if (!value) return ''
  const text = String(value).replace(/_/g, ' ')
  return text[0].toUpperCase() + text.slice(1)
}

function sortedImages(listing) {
  return [...(listing?.listing_images ?? [])].sort((a, b) => a.position - b.position)
}

function Avatar({ person, size = 'small' }) {
  return (
    <span className={`rc-avatar rc-avatar--${size}`} aria-hidden="true">
      {person?.avatar_url ? <img src={person.avatar_url} alt="" /> : getInitials(person?.display_name ?? '?')}
    </span>
  )
}

// ── Listing ─────────────────────────────────────────────────────────────────

export function ListingEvidence({ listing }) {
  if (!listing) return <p className="rc-muted">This listing has been deleted, so there’s nothing to show.</p>
  const images = sortedImages(listing)
  const tags = (listing.listing_tags ?? []).map((link) => link.tags?.name).filter(Boolean)

  return (
    <div className="rc-block">
      {images.length > 0 ? (
        <ul className="rc-photos" aria-label={`${images.length} photos`}>
          {images.map((image, index) => (
            <li key={image.url}>
              <a href={image.url} target="_blank" rel="noreferrer">
                <img src={image.url} alt={`Photo ${index + 1} of ${listing.title}`} />
                <span className="visually-hidden"> (opens full size in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rc-muted">No photos.</p>
      )}
      <p className="rc-title">
        {listing.title} <span className="rc-muted">· {priceLabel(listing)}</span>
      </p>
      <p className="rc-muted">
        {[words(listing.category), words(listing.condition), listing.campus_area, `Status: ${words(listing.status)}`]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {listing.description && <p className="rc-text">{listing.description}</p>}
      {tags.length > 0 && <p className="rc-muted">Tags: {tags.map((tag) => `#${tag}`).join(' ')}</p>}
      <p className="rc-links">
        <Link to={`/listings/${listing.id}`}>Open listing page</Link>
        {listing.seller && <Link to={`/users/${listing.seller.id}`}>Seller’s profile</Link>}
      </p>
    </div>
  )
}

// ── A conversation ──────────────────────────────────────────────────────────

/**
 * Messages between two people. `highlightId` marks the reported message;
 * `reportedId` labels whose messages are the reported person's.
 */
function Thread({ thread, highlightId, reportedId }) {
  const nameOf = (id) =>
    id === thread.buyer_id ? thread.buyer?.display_name ?? 'Buyer' : thread.seller?.display_name ?? 'Seller'

  return (
    <section className="rc-thread" aria-label={`Conversation about ${thread.listing?.title ?? 'a deleted listing'}`}>
      <p className="rc-thread__head">
        {nameOf(thread.buyer_id)} (buyer) and {nameOf(thread.seller_id)} (seller), about{' '}
        {thread.listing ? <Link to={`/listings/${thread.listing.id}`}>“{thread.listing.title}”</Link> : 'a deleted listing'}
        <span className="rc-muted"> · {thread.messages.length} messages</span>
      </p>
      {thread.messages.length ? (
        <ol className="rc-messages">
          {thread.messages.map((message) => (
            <li
              key={message.id}
              className={[
                'rc-message',
                message.sender_id === reportedId && 'rc-message--reported-person',
                message.id === highlightId && 'rc-message--highlight',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <p className="rc-message__meta">
                <span className="rc-message__who">{nameOf(message.sender_id)}</span>
                <time dateTime={message.created_at}>{formatMessageTime(message.created_at)}</time>
                {message.id === highlightId && <span className="rc-flag">Reported message</span>}
              </p>
              <p className="rc-message__body">{message.body}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rc-muted">No messages.</p>
      )}
    </section>
  )
}

// ── Account ─────────────────────────────────────────────────────────────────

function UserEvidence({ profile, listings, threads, reporterName }) {
  if (!profile) return <p className="rc-muted">This account has been deleted, so there’s nothing to show.</p>
  const about = [
    words(profile.affiliation),
    profile.grad_year && `Class of ${profile.grad_year}`,
    `Joined ${new Date(profile.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`,
    `Status: ${words(profile.status)}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="rc-block">
      <div className="rc-person">
        <Avatar person={profile} size="large" />
        <div>
          <p className="rc-title">
            <Link to={`/users/${profile.id}`}>{profile.display_name}</Link>
          </p>
          <p className="rc-muted">{about}</p>
        </div>
      </div>
      <p className="rc-text">{profile.bio ? `“${profile.bio}”` : <span className="rc-muted">No description.</span>}</p>

      <h4 className="rc-subhead">Their listings ({listings.length})</h4>
      {listings.length ? (
        <ul className="rc-listings">
          {listings.map((listing) => {
            const cover = sortedImages(listing)[0]?.url
            return (
              <li key={listing.id}>
                <Link className="rc-listing" to={`/listings/${listing.id}`}>
                  <span className="rc-listing__thumb" aria-hidden="true">
                    {cover ? <img src={cover} alt="" /> : getInitials(listing.title)}
                  </span>
                  <span>
                    {listing.title}
                    <span className="rc-muted">
                      {' '}
                      · {priceLabel(listing)} · {words(listing.status)}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="rc-muted">No listings.</p>
      )}

      <h4 className="rc-subhead">
        Messages with {reporterName ?? 'the reporter'} ({threads.length}{' '}
        {threads.length === 1 ? 'conversation' : 'conversations'})
      </h4>
      {threads.length ? (
        threads.map((thread) => <Thread key={thread.id} thread={thread} reportedId={profile.id} />)
      ) : (
        <p className="rc-muted">They haven’t messaged each other on Husky Exchange.</p>
      )}
    </div>
  )
}

// ── Wrapper ─────────────────────────────────────────────────────────────────

/** Loads and shows the evidence for one report (see fetchReportContext). */
function ReportContext({ report }) {
  const [context, setContext] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    fetchReportContext(report)
      .then((found) => !ignore && setContext(found))
      .catch((err) => {
        console.error(err.cause ?? err)
        if (!ignore) setError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [report])

  if (error) return <p className="rc-error" role="alert">{error}</p>
  if (!context) return <p className="rc-muted" role="status">Loading details…</p>

  if (report.target_type === 'listing') return <ListingEvidence listing={context.listing} />
  if (report.target_type === 'user') {
    return (
      <UserEvidence
        profile={context.profile}
        listings={context.listings}
        threads={context.threads}
        reporterName={report.reporter?.display_name}
      />
    )
  }
  if (report.target_type === 'message') {
    if (!context.thread) return <p className="rc-muted">This conversation has been deleted.</p>
    return (
      <Thread thread={context.thread} highlightId={context.messageId} reportedId={report.target?.sender?.id} />
    )
  }
  return null
}

export default ReportContext
