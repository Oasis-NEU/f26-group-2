import { useState } from 'react'
import { Link } from 'react-router'
import { ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'

import { ADMIN_CHANGED_EVENT, takeDownListing } from '../data/admin'
import { useMyAccount } from '../hooks/useMyAccount'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import './AdminListingTools.css'

/**
 * Admin-only box on a listing page. "Take down listing" hides it from Browse
 * and puts it in review (the seller is notified); the decision to remove it
 * or put it back up happens on the admin page's Listings tab. Nobody else
 * sees this box, and the database refuses these actions for non-admins.
 * `listing` needs id, title, moderation_status, moderation_reason.
 */
function AdminListingTools({ listing }) {
  const account = useMyAccount()
  const [status, setStatus] = useState(listing.moderation_status)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (account?.role !== 'admin' || account.status !== 'active') return null

  async function handleTakeDown() {
    setBusy(true)
    setError('')
    try {
      await takeDownListing(listing.id, note)
      setStatus('in_review')
      setOpen(false)
      // Update the red dot on "Admin" in the nav now (it's waiting for review).
      window.dispatchEvent(new Event(ADMIN_CHANGED_EVENT))
      toast.success(`Took down “${listing.title}”. It’s hidden while it’s reviewed, and the seller was told.`)
    } catch (err) {
      console.error(err.cause ?? err)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="admin-tools" aria-labelledby="admin-tools-heading">
      <h2 className="admin-tools__title" id="admin-tools-heading">
        <ShieldAlert aria-hidden="true" />
        Admin
      </h2>

      {status === 'in_review' && (
        <>
          <p className="admin-tools__text">
            <strong>In review.</strong> This listing is taken down and hidden from Browse. Decide whether to
            remove it or put it back up on the admin page.
          </p>
          <Link className="btn btn--secondary" to="/admin?tab=listings">
            Review it on the admin page
          </Link>
        </>
      )}

      {status === 'removed' && (
        <>
          <p className="admin-tools__text">
            <strong>Removed.</strong> Hidden from everyone but the seller.
            {listing.moderation_reason && ` Reason: ${listing.moderation_reason}`} You can restore it from the
            removal log.
          </p>
          <Link className="btn btn--secondary" to="/admin?tab=listings">
            Open the removal log
          </Link>
        </>
      )}

      {!status && (
        <>
          <p className="admin-tools__text">
            Only admins see this. Take down a listing that might break the Terms: it’s hidden right away
            and goes to review.
          </p>
          <Button variant="destructive" onClick={() => setOpen(true)}>
            Take down listing
          </Button>
        </>
      )}

      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Take down this listing?</DialogTitle>
            <DialogDescription>
              “{listing.title}” will be hidden from Browse and marked “In review”. The seller gets a
              notification. Nothing is deleted: you’ll decide on the admin page whether to remove it or put
              it back up.
            </DialogDescription>
          </DialogHeader>

          <div className="admin-tools__field">
            <label className="admin-tools__label" htmlFor="admin-takedown-note">
              Note to the seller <span className="admin-tools__optional">optional</span>
            </label>
            <textarea
              id="admin-takedown-note"
              className="text-input admin-tools__textarea"
              rows={2}
              maxLength={1000}
              placeholder="e.g. Checking whether this item is allowed."
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          {error && (
            <p className="admin-tools__error" role="alert">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={busy} onClick={handleTakeDown}>
              {busy ? 'Taking down…' : 'Yes, take it down'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

export default AdminListingTools
