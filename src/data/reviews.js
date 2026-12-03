import { supabase } from '../supabaseClient'

// Ratings after a sale: the buyer rates the seller and the seller rates the
// buyer, once each (two_way_ratings migration). A sale can only be rated when
// the seller recorded who bought it.

export const MAX_REVIEW_COMMENT = 500 // reviews_comment_check

function readableError(error, fallback) {
  // Database rules raise messages written for users (P0001).
  if (error?.code === 'P0001') return new Error(error.message, { cause: error })
  if (error?.code === '23505') return new Error('You’ve already rated this sale.', { cause: error })
  return new Error(fallback, { cause: error })
}

// People the seller could have sold a listing to: anyone who messaged about
// it or made a trade offer. The database only accepts one of these as the
// buyer. Whoever's trade offer was accepted comes first.
export async function fetchBuyerOptions(listingId) {
  const [conversations, offers] = await Promise.all([
    supabase
      .from('conversations')
      .select('buyer_id, last_message_at, buyer:users!conversations_buyer_id_fkey(display_name, avatar_url)')
      .eq('listing_id', listingId)
      .order('last_message_at', { ascending: false }),
    supabase
      .from('trade_offers')
      .select('from_user_id, status, from:users!trade_offers_from_user_id_fkey(display_name, avatar_url)')
      .eq('listing_id', listingId),
  ])
  if (conversations.error) throw readableError(conversations.error, 'Couldn’t load who contacted you.')
  if (offers.error) throw readableError(offers.error, 'Couldn’t load who contacted you.')

  const byId = new Map()
  for (const row of conversations.data) {
    byId.set(row.buyer_id, {
      id: row.buyer_id,
      name: row.buyer?.display_name ?? 'Husky Exchange member',
      avatar_url: row.buyer?.avatar_url ?? null,
      accepted_offer: false,
    })
  }
  for (const row of offers.data) {
    const existing = byId.get(row.from_user_id)
    const accepted = row.status === 'accepted'
    if (existing) existing.accepted_offer ||= accepted
    else {
      byId.set(row.from_user_id, {
        id: row.from_user_id,
        name: row.from?.display_name ?? 'Husky Exchange member',
        avatar_url: row.from?.avatar_url ?? null,
        accepted_offer: accepted,
      })
    }
  }
  return [...byId.values()].sort((a, b) => Number(b.accepted_offer) - Number(a.accepted_offer))
}

// Marks a listing sold, to a buyer (a user id from fetchBuyerOptions) or to
// nobody on the site (null). Also used to add the buyer to a listing that's
// already sold. The database tells the buyer in their conversation.
export async function markSold(listingId, buyerId) {
  const { data, error } = await supabase
    .from('listings')
    .update({ status: 'sold', buyer_id: buyerId })
    .eq('id', listingId)
    .select('id, status, sold_at, buyer_id')
    .maybeSingle()
  if (error) throw readableError(error, 'Couldn’t mark it as sold. Try again.')
  if (!data) throw new Error('We couldn’t find that listing, or it isn’t yours.')
  return data
}

// Whether the user has already rated this sale.
export async function hasReviewed(listingId, userId) {
  const { data, error } = await supabase
    .from('reviews')
    .select('id')
    .eq('listing_id', listingId)
    .eq('reviewer_id', userId)
    .maybeSingle()
  if (error) throw readableError(error, 'Couldn’t check your rating.')
  return Boolean(data)
}

// The database works out who's being rated from the listing.
export async function submitReview(listingId, userId, stars, comment) {
  const { error } = await supabase.from('reviews').insert({
    listing_id: listingId,
    reviewer_id: userId,
    stars,
    comment: comment.trim() || null,
  })
  if (error) throw readableError(error, 'Couldn’t save your rating. Try again.')
}

const NO_RATING = {
  avg_rating: null,
  review_count: 0,
  seller_avg: null,
  seller_count: 0,
  buyer_avg: null,
  buyer_count: 0,
}

// A person's ratings: overall, as a seller, and as a buyer. Averages are null
// when there are no reviews of that kind.
export async function fetchRating(userId) {
  const { data, error } = await supabase
    .from('user_ratings')
    .select('avg_rating, review_count, seller_avg, seller_count, buyer_avg, buyer_count')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw readableError(error, 'Couldn’t load ratings.')
  if (!data) return NO_RATING
  // Postgres numerics arrive as strings.
  return {
    ...data,
    avg_rating: data.avg_rating === null ? null : Number(data.avg_rating),
    seller_avg: data.seller_avg === null ? null : Number(data.seller_avg),
    buyer_avg: data.buyer_avg === null ? null : Number(data.buyer_avg),
  }
}

// The newest reviews about a person.
export async function fetchReviewsAbout(userId, limit = 5) {
  const { data, error } = await supabase
    .from('reviews')
    .select('id, stars, comment, reviewer_id, reviewer_role, created_at, reviewer:users!reviews_reviewer_id_fkey(display_name, avatar_url)')
    .eq('reviewee_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw readableError(error, 'Couldn’t load reviews.')

  return data.map((row) => ({
    id: row.id,
    stars: row.stars,
    comment: row.comment,
    // What the reviewer was in the sale: a 'buyer' rated them as a seller.
    reviewer_role: row.reviewer_role,
    reviewer_id: row.reviewer_id,
    reviewer_name: row.reviewer?.display_name ?? 'Former member',
    reviewer_avatar_url: row.reviewer?.avatar_url ?? null,
    created_at: row.created_at,
  }))
}
