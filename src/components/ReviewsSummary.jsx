import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { fetchRating, fetchReviewsAbout } from '../data/reviews'
import { StarRating, Stars } from './StarRating'
import './RateTrade.css'

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

/**
 * Someone's ratings (as a seller and as a buyer) and their newest reviews.
 * `emptyText` shows when nobody has rated them yet.
 */
function ReviewsSummary({ userId, limit = 3, emptyText = 'No ratings yet' }) {
  const [data, setData] = useState(null) // { rating, reviews }
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let ignore = false
    Promise.all([fetchRating(userId), fetchReviewsAbout(userId, limit)])
      .then(([rating, reviews]) => !ignore && setData({ rating, reviews }))
      .catch((error) => {
        console.error(error.cause ?? error)
        if (!ignore) setFailed(true)
      })
    return () => {
      ignore = true
    }
  }, [userId, limit])

  if (failed) return <p className="rate-form__hint">Couldn’t load ratings.</p>
  if (!data) return <p className="rate-form__hint">Loading ratings…</p>

  const { rating, reviews } = data
  if (!rating.review_count) return <p className="rate-form__hint">{emptyText}</p>

  return (
    <div className="reviews-summary">
      <div className="reviews-summary__scores">
        <span>
          <span className="reviews-summary__role">As a seller</span>
          <StarRating value={rating.seller_avg} count={rating.seller_count} label="rating" />
        </span>
        <span>
          <span className="reviews-summary__role">As a buyer</span>
          <StarRating value={rating.buyer_avg} count={rating.buyer_count} label="rating" />
        </span>
      </div>

      {reviews.length > 0 && (
        <ul className="review-list" aria-label="Recent reviews">
          {reviews.map((review) => (
            <li key={review.id} className="review-item">
              <p className="review-item__head">
                <Stars value={review.stars} />
                <span>
                  {review.reviewer_id ? (
                    <Link className="review-item__who" to={`/users/${review.reviewer_id}`}>
                      {review.reviewer_name}
                    </Link>
                  ) : (
                    review.reviewer_name
                  )}{' '}
                  ({review.reviewer_role}) · {formatDate(review.created_at)}
                </span>
              </p>
              {review.comment && <p className="review-item__comment">{review.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default ReviewsSummary
