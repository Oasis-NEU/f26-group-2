import { useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { MAX_REVIEW_COMMENT, submitReview } from '../data/reviews'
import { StarInput } from './StarRating'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import './RateTrade.css'

// The form inside the dialog; mounted only while open, so it starts fresh.
function RateForm({ listingId, otherName, otherRole, onDone }) {
  const { user } = useAuth()
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!stars) {
      setError('Pick from 1 to 5 stars.')
      document.querySelector('input[name="rate-stars"]')?.focus()
      return
    }
    setSaving(true)
    setError('')
    try {
      await submitReview(listingId, user.id, stars, comment)
      onDone()
    } catch (err) {
      console.error(err.cause ?? err)
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form className="rate-form" onSubmit={handleSubmit} noValidate>
      <StarInput
        name="rate-stars"
        legend={`How was ${otherName} as a ${otherRole}?`}
        value={stars}
        onChange={(n) => {
          setStars(n)
          setError('')
        }}
        describedBy={error ? 'rate-error' : undefined}
      />

      <div className="rate-form__group">
        <label className="rate-form__label" htmlFor="rate-comment">
          Add a comment <span className="rate-form__optional">optional</span>
        </label>
        <textarea
          id="rate-comment"
          className="text-input rate-form__textarea"
          rows={3}
          maxLength={MAX_REVIEW_COMMENT}
          placeholder={
            otherRole === 'seller'
              ? 'e.g. Item was exactly as described, easy pickup.'
              : 'e.g. Showed up on time and paid right away.'
          }
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
        <p className="rate-form__hint">Other students can see your rating and comment. You can’t change it later.</p>
      </div>

      {error && (
        <p className="rate-form__error" id="rate-error" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" loading={saving} className="rate-form__submit">
        {saving ? 'Saving…' : 'Submit rating'}
      </Button>
    </form>
  )
}

/**
 * Rate the other side of a sale. `otherRole` is what they were in it:
 * 'seller' (you bought from them) or 'buyer' (you sold to them).
 */
function RateTradeDialog({ open, onOpenChange, listingId, listingTitle, otherName, otherRole, onDone }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rate {otherName}</DialogTitle>
          <DialogDescription>For “{listingTitle}”.</DialogDescription>
        </DialogHeader>
        {open && (
          <RateForm listingId={listingId} otherName={otherName} otherRole={otherRole} onDone={onDone} />
        )}
      </DialogContent>
    </Dialog>
  )
}

export default RateTradeDialog
