import { createContext, useContext } from 'react'

// Lives in its own file (not SavedListingsProvider.jsx) for the same reason
// as auth/AuthContext.js: component files export only components.
export const SavedListingsContext = createContext(null)

// { savedIds, isSaved(id), toggleSave(listing) }. Every heart and Save
// button reads from here, so they all stay in sync.
export function useSavedListings() {
  return useContext(SavedListingsContext)
}
