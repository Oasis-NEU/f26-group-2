import { supabase } from '../supabaseClient'
import { CARD_COLUMNS, toCard } from './listings'

// Saved listings (KAN-58): one saved_listings row per member per listing.
// The database only lets members read and change their own rows, and the row
// is deleted with the listing.

// Ids of every listing the signed-in member has saved.
export async function fetchSavedIds(userId) {
  const { data, error } = await supabase.from('saved_listings').select('listing_id').eq('user_id', userId)
  if (error) throw error
  return new Set(data.map((row) => row.listing_id))
}

export async function saveListing(userId, listingId) {
  const { error } = await supabase.from('saved_listings').insert({ user_id: userId, listing_id: listingId })
  // 23505: already saved (e.g. in another tab), which is what we wanted.
  if (error && error.code !== '23505') throw error
}

export async function unsaveListing(userId, listingId) {
  const { error } = await supabase
    .from('saved_listings')
    .delete()
    .eq('user_id', userId)
    .eq('listing_id', listingId)
  if (error) throw error
}

// Saved listings shaped like feed cards, most recently saved first.
// `hidden` counts saved listings the member can no longer see: once a listing
// is pending or sold, only its seller, buyer and people who messaged about it
// can read it.
export async function fetchSavedListings(userId) {
  const { data, error } = await supabase
    .from('saved_listings')
    .select(`listing_id, listing:listings(${CARD_COLUMNS}, status, seller_id)`)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error

  const visible = data.filter((row) => row.listing)
  return {
    listings: visible.map((row) => ({ ...toCard(row.listing), status: row.listing.status })),
    hiddenIds: data.filter((row) => !row.listing).map((row) => row.listing_id),
  }
}

// Removes saved rows for listings the member can't see any more.
export async function unsaveListings(userId, listingIds) {
  if (!listingIds.length) return
  const { error } = await supabase
    .from('saved_listings')
    .delete()
    .eq('user_id', userId)
    .in('listing_id', listingIds)
  if (error) throw error
}
