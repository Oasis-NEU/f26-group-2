import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/AuthContext'
import EmptyState from '../components/EmptyState'
import Nav from '../components/Nav'
import ReportContext from '../components/ReportContext'
import AdminListings from './AdminListings'
import { Button } from '../components/ui/button'
import {
  ADMIN_CHANGED_EVENT,
  dismissReport,
  fetchAdminCounts,
  fetchReports,
  removeListing,
  searchUsers,
  setUserStatus,
} from '../data/admin'
import { REASON_LABELS } from '../data/reports'
import { useMyAccount } from '../hooks/useMyAccount'
import { getInitials } from '../utils/initials'
import './Admin.css'

const TARGET_LABELS = { listing: 'Listing', user: 'Account', message: 'Message', support: 'Support' }
const OUTCOME_LABELS = {
  dismissed: 'Dismissed',
  listing_removed: 'Listing removed',
  user_suspended: 'Account suspended',
}
const REPORT_FILTERS = [
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'all', label: 'All' },
]

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function Avatar({ name, url }) {
  return (
    <span className="admin-avatar" aria-hidden="true">
      {url ? <img src={url} alt="" /> : getInitials(name ?? '?')}
    </span>
  )
}

function PersonLink({ person }) {
  if (!person) return <span>a deleted account</span>
  return (
    <>
      <Link className="admin-link" to={`/users/${person.id}`}>
        {person.display_name}
      </Link>
      {person.status === 'suspended' && <span className="admin-badge admin-badge--warn">Suspended</span>}
    </>
  )
}

// ── What was reported ───────────────────────────────────────────────────────

function ReportTarget({ report }) {
  const { target } = report
  if (report.target_type === 'listing') {
    if (!target) return <p className="admin-muted">This listing has been deleted.</p>
    return (
      <div className="admin-target">
        <span className="admin-thumb" aria-hidden="true">
          {target.cover_url ? <img src={target.cover_url} alt="" /> : getInitials(target.title)}
        </span>
        <div className="admin-target__text">
          <Link className="admin-link" to={`/listings/${target.id}`}>
            {target.title}
          </Link>
          <span className="admin-muted">
            {target.status} · by <PersonLink person={target.seller} />
          </span>
        </div>
      </div>
    )
  }
  if (report.target_type === 'user') {
    if (!target) return <p className="admin-muted">This account has been deleted.</p>
    return (
      <div className="admin-target">
        <Avatar name={target.display_name} url={target.avatar_url} />
        <div className="admin-target__text">
          <span>
            <PersonLink person={target} />
            {target.role === 'admin' && <span className="admin-badge">Admin</span>}
          </span>
        </div>
      </div>
    )
  }
  if (report.target_type === 'message') {
    if (!target) return <p className="admin-muted">This message has been deleted.</p>
    return (
      <div className="admin-target admin-target--message">
        <blockquote className="admin-quote">{target.body}</blockquote>
        <span className="admin-muted">
          Sent by <PersonLink person={target.sender} /> · {formatDate(target.created_at)}
        </span>
      </div>
    )
  }
  return null
}

// Who an account action applies to: the seller, the person, or the sender.
function accountOf(report) {
  const { target } = report
  if (!target) return null
  if (report.target_type === 'listing') return target.seller
  if (report.target_type === 'user') return target
  if (report.target_type === 'message') return target.sender
  return null
}

// ── One report ──────────────────────────────────────────────────────────────

function ReportCard({ report, myId, onChanged }) {
  const [showDetails, setShowDetails] = useState(false)
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(null) // null | 'remove' | 'suspend'
  const [busy, setBusy] = useState(false)
  const open = report.status === 'open'
  // Contact-form messages (target_type 'support'): no target, just a reply.
  const isSupport = report.target_type === 'support'
  const account = accountOf(report)
  const canSuspend = account && account.status !== 'suspended' && account.id !== myId && account.role !== 'admin'
  const canRemove = report.target_type === 'listing' && report.target
  const noteId = `note-${report.id}`

  // Removing a listing needs a reason (the seller sees it); suspending doesn't.
  function confirmAction() {
    if (confirm === 'remove') {
      if (!note.trim()) {
        toast.error('Add a reason in the note before removing. The seller sees it.')
        document.getElementById(noteId)?.focus()
        return
      }
      run(() => removeListing(report.target, note), 'Listing removed. The seller was told why.')
    } else {
      run(() => setUserStatus(account.id, 'suspended', note), `${account.display_name} suspended.`)
    }
  }

  async function run(action, success) {
    setBusy(true)
    try {
      const closed = await action()
      toast.success(typeof closed === 'number' && closed > 1 ? `${success} ${closed} reports closed.` : success)
      onChanged()
    } catch (error) {
      console.error(error.cause ?? error)
      toast.error(error.message)
      setBusy(false)
    }
  }

  return (
    <li className="admin-card">
      <div className="admin-card__head">
        <span className={`admin-badge ${isSupport ? 'admin-badge--support' : 'admin-badge--reason'}`}>
          {isSupport ? 'Contact message' : (REASON_LABELS[report.reason] ?? report.reason)}
        </span>
        <span className="admin-muted">
          {isSupport ? 'from' : `${TARGET_LABELS[report.target_type]} · reported by`}{' '}
          <PersonLink person={report.reporter} /> · {formatDate(report.created_at)}
        </span>
        {open && report.open_count > 1 && (
          <span className="admin-badge admin-badge--warn">{report.open_count} open reports on this</span>
        )}
      </div>

      <ReportTarget report={report} />

      {report.details && <p className="admin-card__details">“{report.details}”</p>}

      {/* The actual listing, profile, or conversation, so it's not just the reporter's word. */}
      {report.target_type !== 'support' && (
        <div className="admin-evidence">
          <button
            className="admin-evidence__toggle"
            type="button"
            aria-expanded={showDetails}
            aria-controls={`evidence-${report.id}`}
            onClick={() => setShowDetails((open) => !open)}
          >
            {showDetails ? 'Hide details' : 'Show details'}
            <span className="admin-muted">
              {' '}
              {report.target_type === 'listing' && '(full listing and photos)'}
              {report.target_type === 'user' && `(profile, listings, and their messages with ${report.reporter?.display_name ?? 'the reporter'})`}
              {report.target_type === 'message' && '(the whole conversation)'}
            </span>
          </button>
          {showDetails && (
            <div className="admin-evidence__panel" id={`evidence-${report.id}`}>
              <ReportContext report={report} />
            </div>
          )}
        </div>
      )}

      {open ? (
        <div className="admin-card__actions-area">
          <label className="admin-label" htmlFor={noteId}>
            {isSupport ? 'Reply' : 'Note'}{' '}
            <span className="admin-optional">
              {isSupport
                ? 'shown to them on their Contact page'
                : 'optional; the person who reported it sees this with the outcome'}
            </span>
          </label>
          <textarea
            id={noteId}
            className="text-input admin-textarea"
            rows={2}
            maxLength={1000}
            placeholder={isSupport ? 'Your reply' : 'What you decided and why'}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />

          {confirm ? (
            <div className="admin-confirm">
              <p>
                {confirm === 'remove'
                  ? `Remove “${report.target.title}”? It’s hidden from everyone but the seller, who sees the reason you write in the note above (required). It’s kept in the removal log, so it can be restored.`
                  : `Suspend ${account.display_name}? They can’t post, message, or make offers, and their listings leave Browse.`}
              </p>
              <div className="admin-actions">
                <Button
                  variant="destructive"
                  loading={busy}
                  onClick={confirmAction}
                >
                  {confirm === 'remove' ? 'Yes, remove it' : 'Yes, suspend'}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => setConfirm(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="admin-actions">
              {canRemove && (
                <Button variant="destructive" onClick={() => setConfirm('remove')}>
                  Remove listing
                </Button>
              )}
              {canSuspend && (
                <Button variant="destructive" onClick={() => setConfirm('suspend')}>
                  Suspend {report.target_type === 'listing' ? 'seller' : report.target_type === 'message' ? 'sender' : 'account'}
                </Button>
              )}
              <Button
                variant="secondary"
                loading={busy}
                onClick={() =>
                  run(() => dismissReport(report.id, note), isSupport ? 'Reply sent.' : 'Report dismissed.')
                }
              >
                {isSupport ? (note.trim() ? 'Send reply' : 'Mark answered') : 'Dismiss'}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <p className="admin-outcome">
          <span className="admin-badge">
            {isSupport && report.status === 'dismissed' ? 'Answered' : (OUTCOME_LABELS[report.status] ?? report.status)}
          </span>
          <span className="admin-muted">
            by {report.resolver?.display_name ?? 'an admin'}
            {report.resolved_at && ` · ${formatDate(report.resolved_at)}`}
          </span>
          {report.admin_note && (
            <span className="admin-outcome__note">
              {isSupport ? 'Reply' : 'Note'}: {report.admin_note}
            </span>
          )}
        </p>
      )}
    </li>
  )
}

// Filters per tab: reports are opened and closed; contact messages are
// waiting or answered.
const CONTACT_FILTERS = [
  { value: 'open', label: 'Waiting' },
  { value: 'closed', label: 'Answered' },
  { value: 'all', label: 'All' },
]

// The Reports tab (kind 'reports') and the Contact messages tab (kind 'contact').
function ReportsTab({ myId, onChanged, kind = 'reports' }) {
  const isContact = kind === 'contact'
  const [show, setShow] = useState('open')
  const [reports, setReports] = useState(null) // null while loading
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let ignore = false
    fetchReports(show, kind)
      .then((rows) => {
        if (ignore) return
        setReports(rows)
        setFailed(false)
      })
      .catch((error) => {
        console.error(error.cause ?? error)
        if (!ignore) setFailed(true)
      })
    return () => {
      ignore = true
    }
  }, [show, version, kind])

  function handleChanged() {
    setVersion((n) => n + 1)
    onChanged()
  }

  let content
  const noun = isContact ? 'messages' : 'reports'
  if (failed) content = <p className="admin-error" role="alert">Couldn’t load {noun}. Refresh the page to try again.</p>
  else if (!reports) content = <p className="admin-muted" role="status">Loading {noun}…</p>
  else if (!reports.length) {
    content = (
      <EmptyState
        icon={ShieldCheck}
        title={show === 'open' ? (isContact ? 'No messages waiting.' : 'No open reports.') : `No ${noun} here.`}
        description={show === 'open' ? 'You’re all caught up.' : undefined}
      />
    )
  } else {
    content = (
      <ul className="admin-list">
        {reports.map((report) => (
          <ReportCard key={report.id} report={report} myId={myId} onChanged={handleChanged} />
        ))}
      </ul>
    )
  }

  return (
    <section className="admin-section" aria-label={isContact ? 'Contact messages' : 'Reports'}>
      {isContact && (
        <p className="admin-muted">
          Messages sent from the Contact page. Your reply shows up for them there.
        </p>
      )}
      <div className="admin-filters" role="group" aria-label={`Show ${noun}`}>
        {(isContact ? CONTACT_FILTERS : REPORT_FILTERS).map((option) => (
          <button
            key={option.value}
            type="button"
            className={`chip${show === option.value ? ' chip--active' : ''}`}
            aria-pressed={show === option.value}
            onClick={() => {
              setReports(null)
              setShow(option.value)
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      {content}
    </section>
  )
}

// ── Accounts ────────────────────────────────────────────────────────────────

function AccountRow({ person, myId, onChanged }) {
  const [confirm, setConfirm] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const suspended = person.status === 'suspended'
  const isMe = person.id === myId
  const noteId = `account-note-${person.id}`

  async function change(status) {
    setBusy(true)
    try {
      await setUserStatus(person.id, status, note)
      toast.success(status === 'suspended' ? `${person.display_name} suspended.` : `${person.display_name} restored.`)
      setConfirm(false)
      setNote('')
      onChanged()
    } catch (error) {
      console.error(error.cause ?? error)
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="admin-account">
      <div className="admin-account__who">
        <Avatar name={person.display_name} url={person.avatar_url} />
        <span className="admin-target__text">
          <span>
            <PersonLink person={person} />
            {person.role === 'admin' && <span className="admin-badge">Admin</span>}
            {isMe && <span className="admin-muted"> (you)</span>}
          </span>
        </span>
      </div>

      {suspended ? (
        <Button variant="secondary" loading={busy} onClick={() => change('active')}>
          Restore account
        </Button>
      ) : (
        !isMe &&
        person.role !== 'admin' &&
        (confirm ? (
          <div className="admin-account__confirm">
            <label className="admin-label" htmlFor={noteId}>
              Why? <span className="admin-optional">optional</span>
            </label>
            <input
              id={noteId}
              className="text-input admin-input"
              value={note}
              maxLength={1000}
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="admin-actions">
              <Button variant="destructive" loading={busy} onClick={() => change('suspended')}>
                Yes, suspend
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="destructive" onClick={() => setConfirm(true)}>
            Suspend
          </Button>
        ))
      )}
    </li>
  )
}

function AccountsTab({ myId, onChanged }) {
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [people, setPeople] = useState(null)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let ignore = false
    searchUsers(query)
      .then((rows) => {
        if (ignore) return
        setPeople(rows)
        setFailed(false)
      })
      .catch((error) => {
        console.error(error.cause ?? error)
        if (!ignore) setFailed(true)
      })
    return () => {
      ignore = true
    }
  }, [query, version])

  return (
    <section className="admin-section" aria-label="Accounts">
      <form
        className="admin-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          setPeople(null)
          setQuery(draft)
        }}
      >
        <label className="visually-hidden" htmlFor="admin-search">
          Search accounts by name
        </label>
        <input
          id="admin-search"
          className="text-input admin-input"
          type="search"
          placeholder="Search accounts by name"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <p className="admin-muted">{query ? `Accounts matching “${query}”` : 'Suspended accounts'}</p>

      {failed ? (
        <p className="admin-error" role="alert">Couldn’t load accounts.</p>
      ) : !people ? (
        <p className="admin-muted" role="status">Loading…</p>
      ) : !people.length ? (
        <p className="admin-muted">{query ? 'No accounts match that name.' : 'No suspended accounts.'}</p>
      ) : (
        <ul className="admin-list">
          {people.map((person) => (
            <AccountRow
              key={person.id}
              person={person}
              myId={myId}
              onChanged={() => {
                setVersion((n) => n + 1)
                onChanged()
              }}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────

function AdminPage({ myId }) {
  // ?tab=listings (from a listing page's admin box) opens that tab.
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState(() => {
    const wanted = searchParams.get('tab')
    return ['reports', 'contact', 'listings', 'accounts'].includes(wanted) ? wanted : 'reports'
  })
  const [counts, setCounts] = useState(null)

  const loadCounts = useCallback(() => {
    fetchAdminCounts()
      .then(setCounts)
      .catch((error) => console.error(error))
  }, [])

  useEffect(() => {
    loadCounts()
  }, [loadCounts])

  // After closing something: refresh the numbers and the nav's red dot.
  const handleChanged = useCallback(() => {
    loadCounts()
    window.dispatchEvent(new Event(ADMIN_CHANGED_EVENT))
  }, [loadCounts])

  const tabs = [
    { value: 'reports', label: 'Reports', waiting: counts?.openReports ?? 0 },
    { value: 'contact', label: 'Contact messages', waiting: counts?.openMessages ?? 0 },
    { value: 'listings', label: 'Listings', waiting: counts?.inReview ?? 0 },
    { value: 'accounts', label: 'Accounts', waiting: 0 },
  ]

  return (
    <>
      <header className="admin__header">
        <h1 className="admin__title">Admin</h1>
        <p className="admin-muted">Review reports and taken-down listings, answer contact messages, and manage accounts.</p>
      </header>

      <dl className="admin-stats">
        <div className="admin-stats__item">
          <dt>Open reports</dt>
          <dd>{counts?.openReports ?? '–'}</dd>
        </div>
        <div className="admin-stats__item">
          <dt>Messages waiting</dt>
          <dd>{counts?.openMessages ?? '–'}</dd>
        </div>
        <div className="admin-stats__item">
          <dt>Listings in review</dt>
          <dd>{counts?.inReview ?? '–'}</dd>
        </div>
        <div className="admin-stats__item">
          <dt>Suspended accounts</dt>
          <dd>{counts?.suspended ?? '–'}</dd>
        </div>
      </dl>

      <div className="admin-tabs" role="group" aria-label="Admin sections">
        {tabs.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`admin-tab${tab === option.value ? ' admin-tab--active' : ''}`}
            aria-pressed={tab === option.value}
            onClick={() => setTab(option.value)}
          >
            {option.label}
            {/* Red dot, like Messages, when something here needs a look. */}
            {option.waiting > 0 && (
              <>
                <span className="admin-tab__dot" aria-hidden="true" />
                <span className="visually-hidden">, {option.waiting} waiting</span>
              </>
            )}
          </button>
        ))}
      </div>

      {tab === 'accounts' ? (
        <AccountsTab myId={myId} onChanged={handleChanged} />
      ) : tab === 'listings' ? (
        <AdminListings onChanged={handleChanged} />
      ) : (
        // Keyed so switching between Reports and Contact starts fresh.
        <ReportsTab key={tab} kind={tab} myId={myId} onChanged={handleChanged} />
      )}
    </>
  )
}

// /admin: admins only. Everyone else gets a short note; the database refuses
// their requests anyway.
function Admin() {
  const { user } = useAuth()
  const account = useMyAccount()

  let content
  if (!account) content = <p className="admin-muted" role="status">Loading…</p>
  else if (account.role !== 'admin' || account.status !== 'active') {
    content = (
      <section className="admin-card admin-denied">
        <h1 className="admin__title">Admins only</h1>
        <p className="admin-muted">This page is for Husky Exchange admins.</p>
        <Link className="btn btn--secondary" to="/browse">
          Back to Browse
        </Link>
      </section>
    )
  } else content = <AdminPage myId={user.id} />

  return (
    <>
      <Nav variant="app" />
      <main className="container admin">{content}</main>
    </>
  )
}

export default Admin
