import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { PackageOpen } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/AuthContext'
import DashboardNotices from '../components/DashboardNotices'
import EmptyState from '../components/EmptyState'
import MarkSoldDialog from '../components/MarkSoldDialog'
import Nav from '../components/Nav'
import RateTradeDialog from '../components/RateTradeDialog'
import { Button } from '../components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog'
import { deleteListing, fetchMyListings, updateListingStatus } from '../data/myListings'
import { isPastEvent } from '../utils/eventDate'
import './Dashboard.css'

const STATUSES = [
  { value: 'active', label: 'Active', hint: 'On Browse for everyone to see.' },
  { value: 'pending', label: 'Pending', hint: 'Hidden from Browse while you arrange a pickup.' },
  { value: 'sold', label: 'Sold', hint: 'Off Browse. They stay here until you delete them.' },
]

const STATUS_LABELS = Object.fromEntries(STATUSES.map((status) => [status.value, status.label]))

const FILTERS = [{ value: 'all', label: 'All' }, ...STATUSES]

function formatMoney(cents) {
  return `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
}

function formatPrice(listing) {
  if (listing.is_free || listing.price_cents === 0) return 'Free'
  if (listing.price_cents == null) return 'Trade only'
  return formatMoney(listing.price_cents)
}

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// ── Summary ─────────────────────────────────────────────────────────────────

function Summary({ listings }) {
  const count = (status) => listings.filter((listing) => listing.status === status).length
  const sold = listings.filter((listing) => listing.status === 'sold')
  const soldTotal = sold.reduce((sum, listing) => sum + (listing.is_free ? 0 : listing.price_cents ?? 0), 0)

  const stats = [
    { label: 'Active', value: count('active') },
    { label: 'Pending', value: count('pending') },
    { label: 'Sold', value: sold.length },
    { label: 'Sold total', value: formatMoney(soldTotal) },
  ]

  return (
    <dl className="dash-stats">
      {stats.map((stat) => (
        <div key={stat.label} className="dash-stats__item">
          <dt className="dash-stats__label">{stat.label}</dt>
          <dd className="dash-stats__value">{stat.value}</dd>
        </div>
      ))}
    </dl>
  )
}

// ── One listing ─────────────────────────────────────────────────────────────

// For sold listings: who bought it, and the next step for rating them.
function SaleLine({ listing, onAddBuyer, onRate }) {
  if (listing.status !== 'sold') return null

  if (!listing.buyer_id) {
    return (
      <p className="dash-listing__sale">
        <span>No buyer recorded.</span>
        <button className="dash-listing__sale-action" type="button" onClick={() => onAddBuyer(listing)}>
          Add buyer
        </button>
      </p>
    )
  }
  return (
    <p className="dash-listing__sale">
      <span>
        Sold to{' '}
        <Link className="dash-listing__buyer" to={`/users/${listing.buyer_id}`}>
          {listing.buyer_name ?? 'a member'}
        </Link>
        .
      </span>
      {listing.rated_by_me ? (
        <span>You rated them.</span>
      ) : (
        <button className="dash-listing__sale-action" type="button" onClick={() => onRate(listing)}>
          Rate buyer
        </button>
      )}
    </p>
  )
}

// Taken down or removed by an admin: what happened, and what the seller can do.
function ModerationLine({ listing }) {
  if (listing.moderation_status === 'in_review') {
    return (
      <p className="dash-listing__moderation">
        Taken down by an admin and hidden from Browse while it’s reviewed.
        {listing.moderation_reason && ` Note: ${listing.moderation_reason}`}
      </p>
    )
  }
  if (listing.moderation_status === 'removed') {
    return (
      <p className="dash-listing__moderation">
        Removed by an admin. Reason: {listing.moderation_reason}{' '}
        <Link to={`/contact?appeal=${listing.id}&title=${encodeURIComponent(listing.title)}`}>Appeal</Link>
      </p>
    )
  }
  return null
}

const MODERATION_LABELS = { in_review: 'In review', removed: 'Removed' }

function ListingRow({ listing, busy, onStatusChange, onDelete, onAddBuyer, onRate }) {
  const statusId = `status-${listing.id}`
  // While an admin has it taken down, the seller can't change its status or
  // delete it (the database refuses too).
  const moderated = Boolean(listing.moderation_status)
  const dateLine =
    listing.status === 'sold' && listing.sold_at
      ? `Sold ${formatDate(listing.sold_at)}`
      : `Posted ${formatDate(listing.created_at)}`

  return (
    <li className="dash-listing">
      <Link className="dash-listing__thumb" to={`/listings/${listing.id}`} tabIndex={-1} aria-hidden="true">
        {listing.cover_url && <img src={listing.cover_url} alt="" />}
      </Link>

      <div className="dash-listing__body">
        <Link className="dash-listing__title" to={`/listings/${listing.id}`}>
          {listing.title}
        </Link>
        <p className="dash-listing__price">{formatPrice(listing)}</p>
        <p className="dash-listing__meta">
          {moderated ? (
            <span className="dash-badge dash-badge--moderated">{MODERATION_LABELS[listing.moderation_status]}</span>
          ) : (
            <span className={`dash-badge dash-badge--${listing.status}`}>
              {STATUS_LABELS[listing.status] ?? listing.status}
            </span>
          )}
          {/* KAN-62: hidden from Browse, but still yours to delete. */}
          {isPastEvent(listing.event_date) && listing.status !== 'sold' && (
            <span className="dash-badge dash-badge--past">Event passed</span>
          )}
          <span>{[dateLine, listing.campus_area].filter(Boolean).join(' · ')}</span>
        </p>
        <ModerationLine listing={listing} />
        <SaleLine listing={listing} onAddBuyer={onAddBuyer} onRate={onRate} />
      </div>

      <div className="dash-listing__controls">
        <div className="dash-listing__status">
          <label className="dash-listing__status-label" htmlFor={statusId}>
            Status
          </label>
          <select
            id={statusId}
            className="text-input dash-listing__select"
            value={listing.status}
            disabled={busy || moderated}
            title={moderated ? 'An admin has this listing taken down' : undefined}
            onChange={(event) => onStatusChange(listing, event.target.value)}
          >
            {STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </div>

        <div className="dash-listing__buttons">
          <Link
            className="btn btn--secondary"
            to={`/listings/${listing.id}/edit`}
            aria-label={`Edit ${listing.title}`}
          >
            Edit
          </Link>
          {!moderated && (
            <button
              className="btn btn--secondary dash-listing__delete"
              type="button"
              disabled={busy}
              aria-label={`Delete ${listing.title}`}
              onClick={() => onDelete(listing)}
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </li>
  )
}

// ── Delete dialog ───────────────────────────────────────────────────────────

// Deleting can't be undone, so it asks first. (Marking as sold has its own
// dialog, MarkSoldDialog, which also asks who bought it.)
function ConfirmDialog({ action, busy, onConfirm, onCancel }) {
  const title = action?.listing.title
  const deleteText =
    action?.listing.status === 'sold'
      ? `“${title}”, its photos, and messages about it will be deleted. Any review of the sale stays on your profile. This can’t be undone.`
      : `“${title}”, its photos, and messages about it will be deleted. This can’t be undone.`

  return (
    <Dialog open={Boolean(action)} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this listing?</DialogTitle>
          <DialogDescription>{deleteText}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
          <Button variant="destructive" loading={busy} onClick={onConfirm}>
            Delete listing
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────

function Dashboard() {
  const { user } = useAuth()
  const [listings, setListings] = useState(null) // null while loading
  const [loadError, setLoadError] = useState(false)
  const [filter, setFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [confirm, setConfirm] = useState(null) // { type: 'delete', listing }
  const [soldFor, setSoldFor] = useState(null) // listing being marked sold / given a buyer
  const [rateFor, setRateFor] = useState(null) // sold listing whose buyer is being rated

  useEffect(() => {
    fetchMyListings(user.id)
      .then(setListings)
      .catch((error) => {
        console.error(error)
        setLoadError(true)
      })
  }, [user.id])

  async function applyStatus(listing, status) {
    setBusyId(listing.id)
    try {
      const saved = await updateListingStatus(listing.id, status)
      setListings((current) =>
        current.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)),
      )
      toast.success(`“${listing.title}” is now ${STATUS_LABELS[saved.status].toLowerCase()}.`)
    } catch (error) {
      console.error(error)
      toast.error(error.message || 'Couldn’t change the status. Try again.')
    } finally {
      setBusyId(null)
      setConfirm(null)
    }
  }

  async function removeListing(listing) {
    setBusyId(listing.id)
    try {
      await deleteListing(listing)
      setListings((current) => current.filter((item) => item.id !== listing.id))
      toast.success(`Deleted “${listing.title}”.`)
    } catch (error) {
      console.error(error)
      toast.error(error.message || 'Couldn’t delete that listing. Try again.')
    } finally {
      setBusyId(null)
      setConfirm(null)
    }
  }

  function handleStatusChange(listing, status) {
    if (status === listing.status) return
    if (status === 'sold') setSoldFor(listing)
    else applyStatus(listing, status)
  }

  function handleConfirm() {
    removeListing(confirm.listing)
  }

  function handleSold(saved, buyer) {
    const listing = soldFor
    setListings((current) =>
      current.map((item) =>
        item.id === saved.id ? { ...item, ...saved, buyer_name: buyer?.name ?? null } : item,
      ),
    )
    setSoldFor(null)
    toast.success(
      buyer
        ? `Marked “${listing.title}” as sold to ${buyer.name}. You can rate each other now.`
        : `Marked “${listing.title}” as sold.`,
    )
  }

  function handleRated() {
    const listing = rateFor
    setListings((current) =>
      current.map((item) => (item.id === listing.id ? { ...item, rated_by_me: true } : item)),
    )
    setRateFor(null)
    toast.success(`Thanks! Your rating of ${listing.buyer_name ?? 'the buyer'} is saved.`)
  }

  // "Taken down" shows up as a filter only when an admin has taken something down.
  const matchesFilter = (listing, value) =>
    value === 'all' || (value === 'moderated' ? Boolean(listing.moderation_status) : listing.status === value)
  const countFor = (value) => listings.filter((listing) => matchesFilter(listing, value)).length
  const shown = listings?.filter((listing) => matchesFilter(listing, filter)) ?? []
  const filterOptions =
    listings && listings.some((listing) => listing.moderation_status)
      ? [...FILTERS, { value: 'moderated', label: 'Taken down' }]
      : FILTERS

  let content
  if (loadError) {
    content = (
      <p className="field__error" role="alert">
        Couldn’t load your listings. Refresh the page to try again.
      </p>
    )
  } else if (!listings) {
    content = (
      <p className="dash__muted" role="status">
        Loading your listings…
      </p>
    )
  } else if (!listings.length) {
    content = (
      <EmptyState
        icon={PackageOpen}
        title="You haven’t listed anything yet."
        description="Post your first item and it’ll show up here."
        action={
          <Link className="btn btn--primary" to="/sell">
            Sell an item
          </Link>
        }
      />
    )
  } else {
    const currentFilter = STATUSES.find((status) => status.value === filter)
    content = (
      <>
        <Summary listings={listings} />

        <section className="dash__list" aria-labelledby="dash-list-heading">
          <h2 className="visually-hidden" id="dash-list-heading">
            Your listings
          </h2>
          <div className="dash__filters" role="group" aria-label="Show listings">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`chip${filter === option.value ? ' chip--active' : ''}`}
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
              >
                {option.label} ({countFor(option.value)})
              </button>
            ))}
          </div>
          {currentFilter && <p className="dash__muted">{currentFilter.hint}</p>}

          {shown.length ? (
            <ul className="dash-listings">
              {shown.map((listing) => (
                <ListingRow
                  key={listing.id}
                  listing={listing}
                  busy={busyId === listing.id}
                  onStatusChange={handleStatusChange}
                  onDelete={(item) => setConfirm({ type: 'delete', listing: item })}
                  onAddBuyer={setSoldFor}
                  onRate={setRateFor}
                />
              ))}
            </ul>
          ) : (
            <p className="dash__empty">No {(currentFilter?.label ?? 'taken-down').toLowerCase()} listings.</p>
          )}
        </section>
      </>
    )
  }

  return (
    <>
      <Nav variant="app" />

      <main className="container dash">
        <header className="dash__header">
          <h1 className="dash__title">Seller dashboard</h1>
          <Link className="btn btn--primary" to="/sell">
            Sell an item
          </Link>
        </header>

        <DashboardNotices />

        {content}
      </main>

      <ConfirmDialog
        action={confirm}
        busy={Boolean(busyId)}
        onConfirm={handleConfirm}
        onCancel={() => setConfirm(null)}
      />
      <MarkSoldDialog listing={soldFor} onOpenChange={(open) => !open && setSoldFor(null)} onSold={handleSold} />
      <RateTradeDialog
        open={Boolean(rateFor)}
        onOpenChange={(open) => !open && setRateFor(null)}
        listingId={rateFor?.id}
        listingTitle={rateFor?.title}
        otherName={rateFor?.buyer_name ?? 'the buyer'}
        otherRole="buyer"
        onDone={handleRated}
      />
    </>
  )
}

export default Dashboard
