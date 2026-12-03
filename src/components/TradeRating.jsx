import { useEffect, useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { fetchRating, hasReviewed } from '../data/reviews'
import RateTradeDialog from './RateTradeDialog'
import { StarRating } from './StarRating'
import './RateTrade.css'

/**
 * The other person's rating, for a conversation header. As a seller you see
 * how they've been rated as a buyer, and the other way round, falling back to
 * their overall rating.
 */
export function PersonRating({ userId, as }) {
  const [rating, setRating] = useState(null)

  useEffect(() => {
    let ignore = false
    if (!userId) return undefined
    fetchRating(userId)
      .then((found) => !ignore && setRating(found))
      .catch((error) => console.error(error.cause ?? error))
    return () => {
      ignore = true
    }
  }, [userId])

  if (!rating) return null
  const asRole = as === 'seller' ? [rating.seller_avg, rating.seller_count] : [rating.buyer_avg, rating.buyer_count]
  const [value, count] = asRole[1] ? asRole : [rating.avg_rating, rating.review_count]
  return <StarRating value={value} count={count} label="rating" />
}

/**
 * "Rate your trade" in a conversation, once the listing is sold to the buyer
 * in it. Both sides see it until they've rated.
 */
export function TradeRatingPrompt({ conversation }) {
  const { user } = useAuth()
  const { listing } = conversation
  const isThisSale = listing.status === 'sold' && listing.buyer_id && listing.buyer_id === conversation.buyer_id
  // undefined while checking, then true / false
  const [rated, setRated] = useState(undefined)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let ignore = false
    if (!isThisSale) return undefined
    hasReviewed(listing.id, user.id)
      .then((found) => !ignore && setRated(found))
      .catch((error) => {
        console.error(error.cause ?? error)
        if (!ignore) setRated(true) // Don't nag if we can't tell.
      })
    return () => {
      ignore = true
    }
  }, [isThisSale, listing.id, user.id])

  if (!isThisSale || rated === undefined) return null

  const otherName = conversation.other_name
  // What the other person was in this sale.
  const otherRole = conversation.role === 'buyer' ? 'seller' : 'buyer'

  if (rated) {
    return (
      <p className="rate-prompt rate-prompt--done" role="status">
        You rated {otherName} for this sale. Thanks!
      </p>
    )
  }

  return (
    <div className="rate-prompt">
      <p className="rate-prompt__text">
        {conversation.role === 'buyer'
          ? `You bought “${listing.title}”. How was ${otherName} as a seller?`
          : `You sold “${listing.title}” to ${otherName}. How were they as a buyer?`}
      </p>
      <button className="btn btn--primary" type="button" onClick={() => setOpen(true)}>
        Rate {otherName}
      </button>
      <RateTradeDialog
        open={open}
        onOpenChange={setOpen}
        listingId={listing.id}
        listingTitle={listing.title}
        otherName={otherName}
        otherRole={otherRole}
        onDone={() => {
          setOpen(false)
          setRated(true)
        }}
      />
    </div>
  )
}
