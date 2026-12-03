import { useEffect, useState } from 'react'

import { fetchBuyerOptions, markSold } from '../data/reviews'
import { getInitials } from '../utils/initials'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import './RateTrade.css'

// Radio value for "not someone on Husky Exchange".
const OFF_SITE = 'off-site'

function BuyerForm({ listing, onSold }) {
  const [options, setOptions] = useState(null) // null while loading
  const [choice, setChoice] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let ignore = false
    fetchBuyerOptions(listing.id)
      .then((found) => {
        if (ignore) return
        setOptions(found)
        // Preselect only when it's clear: an accepted trade offer, or a
        // listing that's already sold to someone.
        const accepted = found.find((person) => person.accepted_offer)
        if (listing.buyer_id) setChoice(listing.buyer_id)
        else if (accepted) setChoice(accepted.id)
        else if (!found.length) setChoice(OFF_SITE)
      })
      .catch((err) => {
        console.error(err.cause ?? err)
        if (!ignore) {
          setOptions([])
          setChoice(OFF_SITE)
        }
      })
    return () => {
      ignore = true
    }
  }, [listing.id, listing.buyer_id])

  async function handleSubmit(event) {
    event.preventDefault()
    if (!choice) {
      setError('Choose who bought it.')
      document.querySelector('input[name="sold-buyer"]')?.focus()
      return
    }
    setSaving(true)
    setError('')
    try {
      const saved = await markSold(listing.id, choice === OFF_SITE ? null : choice)
      onSold(saved, options.find((person) => person.id === saved.buyer_id) ?? null)
    } catch (err) {
      console.error(err.cause ?? err)
      setError(err.message)
      setSaving(false)
    }
  }

  if (!options) return <p className="rate-form__hint">Loading who contacted you…</p>

  return (
    <form className="rate-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="rate-form__group" aria-describedby={error ? 'sold-error' : 'sold-hint'}>
        <legend className="rate-form__label">Who bought it?</legend>
        <div className="buyer-choices">
          {options.map((person) => (
            <label key={person.id} className="buyer-choice">
              <input
                type="radio"
                name="sold-buyer"
                value={person.id}
                checked={choice === person.id}
                onChange={() => {
                  setChoice(person.id)
                  setError('')
                }}
              />
              <span className="buyer-choice__avatar" aria-hidden="true">
                {person.avatar_url ? <img src={person.avatar_url} alt="" /> : getInitials(person.name)}
              </span>
              <span className="buyer-choice__text">
                <span className="buyer-choice__name">{person.name}</span>
                {person.accepted_offer && <span className="buyer-choice__meta">You accepted their trade offer</span>}
              </span>
            </label>
          ))}
          <label className="buyer-choice">
            <input
              type="radio"
              name="sold-buyer"
              value={OFF_SITE}
              checked={choice === OFF_SITE}
              onChange={() => {
                setChoice(OFF_SITE)
                setError('')
              }}
            />
            <span className="buyer-choice__text">
              <span className="buyer-choice__name">Someone else</span>
              <span className="buyer-choice__meta">Not someone who messaged you here. No ratings for this sale.</span>
            </span>
          </label>
        </div>
        <p className="rate-form__hint" id="sold-hint">
          Picking the buyer lets you rate each other. They’ll get a note in your conversation.
        </p>
      </fieldset>

      {error && (
        <p className="rate-form__error" id="sold-error" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" loading={saving} className="rate-form__submit">
        {listing.status === 'sold' ? 'Save buyer' : 'Mark as sold'}
      </Button>
    </form>
  )
}

/**
 * Mark a listing sold and say who bought it, or add the buyer to a listing
 * that's already sold. onSold(savedRow, buyer) gets the buyer's
 * { id, name } or null.
 */
function MarkSoldDialog({ listing, onOpenChange, onSold }) {
  const alreadySold = listing?.status === 'sold'
  return (
    <Dialog open={Boolean(listing)} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{alreadySold ? 'Add the buyer' : 'Mark as sold'}</DialogTitle>
          <DialogDescription>
            {alreadySold
              ? `Who bought “${listing.title}”?`
              : `“${listing?.title}” will come off Browse. It stays on your dashboard until you delete it.`}
          </DialogDescription>
        </DialogHeader>
        {listing && <BuyerForm listing={listing} onSold={onSold} />}
      </DialogContent>
    </Dialog>
  )
}

export default MarkSoldDialog
