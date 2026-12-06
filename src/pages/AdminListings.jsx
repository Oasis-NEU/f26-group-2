import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'

import EmptyState from '../components/EmptyState'
import { ListingEvidence } from '../components/ReportContext'
import { Button } from '../components/ui/button'
import {
  deleteLogEntriesOlderThan,
  deleteLogEntry,
  fetchListingsInReview,
  fetchModerationLog,
  removeListing,
  restoreListing,
} from '../data/admin'

const VIEWS = [
  { value: 'review', label: 'In review' },
  { value: 'log', label: 'Removal log' },
]

const LOG_FILTERS = [
  { value: 'all', label: 'Everything' },
  { value: 'removed', label: 'Removed' },
  { value: 'taken_down', label: 'Taken down' },
  { value: 'restored', label: 'Restored' },
]

const ACTION_LABELS = { taken_down: 'Taken down', removed: 'Removed', restored: 'Put back up' }

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

// ── A listing waiting for a decision ────────────────────────────────────────

function ReviewCard({ listing, onDone }) {
  const [decision, setDecision] = useState(null) // null | 'remove' | 'restore'
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const textId = `decision-${listing.id}`

  async function confirm() {
    if (decision === 'remove' && !text.trim()) {
      setError('Add a reason. The seller sees it, and it’s kept in the removal log.')
      document.getElementById(textId)?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      if (decision === 'remove') {
        const closed = await removeListing(listing, text)
        toast.success(
          closed > 0
            ? `Removed “${listing.title}” and closed ${closed} ${closed === 1 ? 'report' : 'reports'}.`
            : `Removed “${listing.title}”. The seller was told why.`,
        )
      } else {
        await restoreListing(listing.id, text)
        toast.success(`“${listing.title}” is back up. The seller was told.`)
      }
      onDone()
    } catch (err) {
      console.error(err.cause ?? err)
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <li className="admin-card">
      <div className="admin-card__head">
        <span className="admin-badge admin-badge--warn">In review</span>
        <span className="admin-muted">
          Taken down by {listing.moderator?.display_name ?? 'an admin'} · {formatDate(listing.moderated_at)}
        </span>
      </div>
      {listing.moderation_reason && <p className="admin-card__details">Note: “{listing.moderation_reason}”</p>}

      <div className="admin-evidence__panel">
        <ListingEvidence listing={listing} />
      </div>

      {decision ? (
        <div className="admin-confirm">
          <p>
            {decision === 'remove'
              ? 'Remove this listing? It stays hidden from everyone but the seller, who sees your reason. It’s kept in the removal log, so it can be restored later.'
              : 'Put this listing back up? It shows on Browse again and the seller is told.'}
          </p>
          <label className="admin-label" htmlFor={textId}>
            {decision === 'remove' ? 'Reason (required, the seller sees it)' : 'Note to the seller (optional)'}
          </label>
          <textarea
            id={textId}
            className="text-input admin-textarea"
            rows={2}
            maxLength={1000}
            placeholder={decision === 'remove' ? 'e.g. Alcohol isn’t allowed on Husky Exchange.' : 'e.g. Looks fine, thanks for your patience.'}
            aria-invalid={Boolean(error)}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setError('')
            }}
          />
          {error && (
            <p className="admin-error" role="alert">
              {error}
            </p>
          )}
          <div className="admin-actions">
            <Button variant={decision === 'remove' ? 'destructive' : 'primary'} loading={busy} onClick={confirm}>
              {decision === 'remove' ? 'Yes, remove it' : 'Yes, put it back up'}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setDecision(null)
                setError('')
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="admin-actions">
          <Button variant="secondary" onClick={() => setDecision('restore')}>
            Put it back up
          </Button>
          <Button variant="destructive" onClick={() => setDecision('remove')}>
            Remove listing
          </Button>
        </div>
      )}
    </li>
  )
}

// ── One log entry ───────────────────────────────────────────────────────────

function LogEntry({ entry, onRestored, onDeleted }) {
  const [confirming, setConfirming] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const current = entry.listing?.moderation_status ?? null
  // Restore from the latest removal of a listing that's still removed.
  const canRestore = entry.action === 'removed' && current === 'removed'
  // Open cases (still removed or in review) stay in the log; the database
  // refuses to delete them too.
  const canDelete = current === null

  async function remove() {
    setBusy(true)
    try {
      await deleteLogEntry(entry.id)
      toast.success('Log entry deleted.')
      onDeleted()
    } catch (err) {
      console.error(err.cause ?? err)
      toast.error(err.message)
      setBusy(false)
    }
  }
  const noteId = `restore-${entry.id}`

  async function restore() {
    setBusy(true)
    try {
      await restoreListing(entry.listing_id, note)
      toast.success(`“${entry.listing_title}” is back up. The seller was told.`)
      onRestored()
    } catch (err) {
      console.error(err.cause ?? err)
      toast.error(err.message)
      setBusy(false)
    }
  }

  return (
    <li className="admin-card admin-log">
      <div className="admin-card__head">
        <span className={`admin-badge admin-log__action admin-log__action--${entry.action}`}>
          {ACTION_LABELS[entry.action]}
        </span>
        <span className="admin-muted">
          by {entry.admin?.display_name ?? 'an admin'} · {formatDate(entry.created_at)}
        </span>
      </div>
      <p className="admin-log__title">
        {entry.listing ? (
          <Link className="admin-link" to={`/listings/${entry.listing_id}`}>
            {entry.listing_title}
          </Link>
        ) : (
          <span>
            {entry.listing_title} <span className="admin-muted">(deleted)</span>
          </span>
        )}
        <span className="admin-muted">
          {' '}
          · seller{' '}
          {entry.seller ? (
            <Link className="admin-link" to={`/users/${entry.seller.id}`}>
              {entry.seller.display_name}
            </Link>
          ) : (
            'deleted account'
          )}
        </span>
      </p>
      {entry.reason && <p className="admin-card__details">{entry.action === 'removed' ? 'Reason' : 'Note'}: {entry.reason}</p>}

      {canRestore &&
        (confirming ? (
          <div className="admin-confirm">
            <p>Restore this listing? It shows on Browse again and the seller is told.</p>
            <label className="admin-label" htmlFor={noteId}>
              Note to the seller <span className="admin-optional">optional</span>
            </label>
            <textarea
              id={noteId}
              className="text-input admin-textarea"
              rows={2}
              maxLength={1000}
              placeholder="e.g. Thanks for explaining, it’s back up."
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="admin-actions">
              <Button loading={busy} onClick={restore}>
                Yes, restore it
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="admin-actions">
            <Button variant="secondary" onClick={() => setConfirming(true)}>
              Restore listing
            </Button>
          </div>
        ))}
      {entry.action === 'removed' && current === null && entry.listing && (
        <p className="admin-muted">Restored since.</p>
      )}

      {canDelete &&
        !confirming &&
        (confirmingDelete ? (
          <div className="admin-confirm">
            <p>Delete this log entry? It’s gone for good. The listing itself isn’t changed.</p>
            <div className="admin-actions">
              <Button variant="destructive" loading={busy} onClick={remove}>
                Yes, delete entry
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirmingDelete(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <button className="admin-log__delete" type="button" onClick={() => setConfirmingDelete(true)}>
            Delete entry
          </button>
        ))}
      {!canDelete && (
        <p className="admin-muted">
          Kept while the listing is {current === 'in_review' ? 'in review' : 'removed'}.
        </p>
      )}
    </li>
  )
}

// ── Clear old entries ───────────────────────────────────────────────────────

const AGE_OPTIONS = [30, 90]

// Bulk clean-up: delete entries older than 30 or 90 days, after a confirm.
function ClearOldEntries({ onCleared }) {
  const [days, setDays] = useState(null) // null, or the age being confirmed
  const [busy, setBusy] = useState(false)

  async function clear() {
    setBusy(true)
    try {
      const deleted = await deleteLogEntriesOlderThan(days)
      toast.success(
        deleted
          ? `Deleted ${deleted} ${deleted === 1 ? 'entry' : 'entries'} older than ${days} days.`
          : `No entries older than ${days} days to delete.`,
      )
      setDays(null)
      onCleared()
    } catch (err) {
      console.error(err.cause ?? err)
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (days) {
    return (
      <div className="admin-confirm">
        <p>
          Delete every log entry older than {days} days? Entries for listings that are still removed or in
          review are kept. This can’t be undone.
        </p>
        <div className="admin-actions">
          <Button variant="destructive" loading={busy} onClick={clear}>
            Yes, delete them
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setDays(null)}>
            Cancel
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="admin-log__clear">
      <span className="admin-muted">Clean up:</span>
      {AGE_OPTIONS.map((age) => (
        <button key={age} className="admin-log__delete" type="button" onClick={() => setDays(age)}>
          Delete entries older than {age} days
        </button>
      ))}
    </div>
  )
}

// ── Tab ─────────────────────────────────────────────────────────────────────

/** Admin page "Listings" tab: listings in review, and the removal log. */
function AdminListings({ onChanged }) {
  const [view, setView] = useState('review')
  const [logFilter, setLogFilter] = useState('all')
  const [rows, setRows] = useState(null)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let ignore = false
    const load = view === 'review' ? fetchListingsInReview() : fetchModerationLog(logFilter)
    load
      .then((found) => {
        if (ignore) return
        setRows(found)
        setFailed(false)
      })
      .catch((error) => {
        console.error(error.cause ?? error)
        if (!ignore) setFailed(true)
      })
    return () => {
      ignore = true
    }
  }, [view, logFilter, version])

  function handleChanged() {
    setVersion((n) => n + 1)
    onChanged()
  }

  let content
  if (failed) content = <p className="admin-error" role="alert">Couldn’t load this. Refresh the page to try again.</p>
  else if (!rows) content = <p className="admin-muted" role="status">Loading…</p>
  else if (!rows.length) {
    content =
      view === 'review' ? (
        <EmptyState icon={ShieldCheck} title="No listings in review." description="Take one down from its listing page to review it here." />
      ) : (
        <p className="admin-muted">Nothing in the log yet.</p>
      )
  } else {
    content = (
      <ul className="admin-list">
        {view === 'review'
          ? rows.map((listing) => <ReviewCard key={listing.id} listing={listing} onDone={handleChanged} />)
          : rows.map((entry) => (
              <LogEntry key={entry.id} entry={entry} onRestored={handleChanged} onDeleted={() => setVersion((n) => n + 1)} />
            ))}
      </ul>
    )
  }

  return (
    <section className="admin-section" aria-label="Listings">
      <p className="admin-muted">
        Listings taken down from their page wait here. Removing one hides it and tells the seller why;
        nothing is deleted, so it can be restored from the log.
      </p>
      <div className="admin-filters" role="group" aria-label="Show">
        {VIEWS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`chip${view === option.value ? ' chip--active' : ''}`}
            aria-pressed={view === option.value}
            onClick={() => {
              setRows(null)
              setView(option.value)
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      {view === 'log' && <ClearOldEntries onCleared={() => setVersion((n) => n + 1)} />}
      {view === 'log' && (
        <div className="admin-filters" role="group" aria-label="Filter the log">
          {LOG_FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`chip${logFilter === option.value ? ' chip--active' : ''}`}
              aria-pressed={logFilter === option.value}
              onClick={() => {
                setRows(null)
                setLogFilter(option.value)
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {content}
    </section>
  )
}

export default AdminListings
