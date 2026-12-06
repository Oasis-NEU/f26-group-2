import { Heart } from 'lucide-react'

import { useSavedListings } from '../hooks/useSavedListings'

// "Save" on the listing page (KAN-58). Same look as ShareButton; the heart
// fills red once the listing is saved.
function SaveButton({ listing, className = '' }) {
  const { isSaved, toggleSave } = useSavedListings()
  const saved = isSaved(listing.id)

  return (
    <button
      className={`btn btn--secondary save-button ${saved ? 'save-button--saved' : ''} ${className}`.trim()}
      type="button"
      aria-pressed={saved}
      onClick={() => toggleSave(listing)}
    >
      <Heart aria-hidden="true" fill={saved ? 'currentColor' : 'none'} />
      {saved ? 'Saved' : 'Save'}
    </button>
  )
}

export default SaveButton
