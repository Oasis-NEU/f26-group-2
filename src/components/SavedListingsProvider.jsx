import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { useAuth } from '../auth/AuthContext'
import { fetchSavedIds, saveListing, unsaveListing } from '../data/saved'
import { SavedListingsContext } from '../hooks/useSavedListings'

const EMPTY = new Set()

// Loads the signed-in member's saved listing ids once, then keeps them in
// memory. Toggling updates the hearts right away and rolls back if the
// database says no.
export function SavedListingsProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const navigate = useNavigate()
  // { userId, ids }: ids loaded for someone else (or nobody) don't count.
  const [saved, setSaved] = useState({ userId: null, ids: EMPTY })
  // Listing ids with a request in flight, so double taps don't race.
  const pending = useRef(new Set())

  useEffect(() => {
    if (!userId) return undefined
    let ignore = false
    fetchSavedIds(userId)
      .then((ids) => {
        if (!ignore) setSaved({ userId, ids })
      })
      .catch((error) => console.error(error))
    return () => {
      ignore = true
    }
  }, [userId])

  const savedIds = saved.userId === userId ? saved.ids : EMPTY

  const setOne = useCallback(
    (listingId, isSaved) => {
      setSaved((current) => {
        const ids = new Set(current.userId === userId ? current.ids : EMPTY)
        if (isSaved) ids.add(listingId)
        else ids.delete(listingId)
        return { userId, ids }
      })
    },
    [userId],
  )

  const toggleSave = useCallback(
    async (listing) => {
      if (!userId || pending.current.has(listing.id)) return
      const wasSaved = savedIds.has(listing.id)
      pending.current.add(listing.id)
      setOne(listing.id, !wasSaved)
      try {
        if (wasSaved) {
          await unsaveListing(userId, listing.id)
          toast('Removed from saved.')
        } else {
          await saveListing(userId, listing.id)
          toast.success('Saved.', { action: { label: 'View saved', onClick: () => navigate('/saved') } })
        }
      } catch (error) {
        console.error(error)
        setOne(listing.id, wasSaved)
        toast.error(wasSaved ? 'Couldn’t remove it. Try again.' : 'Couldn’t save it. Try again.')
      } finally {
        pending.current.delete(listing.id)
      }
    },
    [userId, savedIds, setOne, navigate],
  )

  const value = useMemo(
    () => ({
      // false until the saved ids for this member have loaded.
      ready: Boolean(userId) && saved.userId === userId,
      savedIds,
      isSaved: (listingId) => savedIds.has(listingId),
      toggleSave,
      // For the Saved page, after it clears listings that are gone.
      forget: (listingIds) => listingIds.forEach((id) => setOne(id, false)),
    }),
    [userId, saved.userId, savedIds, toggleSave, setOne],
  )

  return <SavedListingsContext.Provider value={value}>{children}</SavedListingsContext.Provider>
}
