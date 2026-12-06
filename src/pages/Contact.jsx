import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import Nav from '../components/Nav'
import { Button } from '../components/ui/button'
import {
  CONTACT_TOPICS,
  MAX_CONTACT_MESSAGE,
  REASON_LABELS,
  fetchMySubmissions,
  sendContactMessage,
} from '../data/reports'
import './InfoPage.css'
import './Contact.css'

const KIND_LABELS = {
  support: 'Message to the team',
  listing: 'Report about a listing',
  user: 'Report about an account',
  message: 'Report about a message',
}

// What happened, in the sender's words.
function outcomeLabel(item) {
  if (item.status === 'open') return item.target_type === 'support' ? 'Waiting for a reply' : 'Waiting for review'
  if (item.status === 'dismissed') return item.target_type === 'support' ? 'Answered' : 'Reviewed, no action needed'
  if (item.status === 'listing_removed') return 'Listing removed'
  if (item.status === 'user_suspended') return 'Account suspended'
  return item.status
}

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// ── Form ────────────────────────────────────────────────────────────────────

function ContactForm({ onSent, initialTopic = CONTACT_TOPICS[0], initialMessage = '' }) {
  const { user } = useAuth()
  const [topic, setTopic] = useState(initialTopic)
  const [message, setMessage] = useState(initialMessage)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!message.trim()) {
      setError('Write a message before sending.')
      document.getElementById('contact-message')?.focus()
      return
    }
    setSending(true)
    setError('')
    try {
      await sendContactMessage({ userId: user.id, topic, message })
      setMessage('')
      onSent()
    } catch (err) {
      console.error(err.cause ?? err)
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit} noValidate>
      <div className="contact-form__field">
        <label className="contact-form__label" htmlFor="contact-topic">
          What’s it about?
        </label>
        <select
          id="contact-topic"
          className="text-input contact-form__select"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
        >
          {CONTACT_TOPICS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div className="contact-form__field">
        <div className="contact-form__label-row">
          <label className="contact-form__label" htmlFor="contact-message">
            Message
          </label>
          <span className="contact-form__count">
            {message.length}/{MAX_CONTACT_MESSAGE}
          </span>
        </div>
        <textarea
          id="contact-message"
          className="text-input contact-form__textarea"
          rows={5}
          maxLength={MAX_CONTACT_MESSAGE}
          placeholder="Tell us what’s going on. Include a listing title or a person’s name if it helps."
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'contact-error contact-hint' : 'contact-hint'}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value)
            setError('')
          }}
        />
        <p className="contact-form__hint" id="contact-hint">
          We’ll reply on this page. Don’t include passwords or payment details.
        </p>
      </div>

      {error && (
        <p className="contact-form__error" id="contact-error" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" loading={sending} className="contact-form__submit">
        {sending ? 'Sending…' : 'Send message'}
      </Button>
    </form>
  )
}

// ── What you've sent ────────────────────────────────────────────────────────

function Submissions({ items }) {
  if (!items) return <p className="contact-muted" role="status">Loading…</p>
  if (!items.length) {
    return <p className="contact-muted">Nothing yet. Messages and reports you send show up here, with our replies.</p>
  }
  return (
    <ul className="submissions">
      {items.map((item) => (
        <li key={item.id} className="submission">
          <p className="submission__head">
            <span className="submission__kind">{KIND_LABELS[item.target_type] ?? 'Report'}</span>
            <span className={`submission__status submission__status--${item.status}`}>{outcomeLabel(item)}</span>
          </p>
          <p className="contact-muted">
            Sent {formatDate(item.created_at)}
            {item.target_type !== 'support' && ` · ${REASON_LABELS[item.reason] ?? item.reason}`}
          </p>
          {item.details && <p className="submission__text">{item.details}</p>}
          {item.admin_note && (
            <p className="submission__reply">
              <span className="submission__reply-label">Reply from the team</span>
              {item.admin_note}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────

// /contact?appeal=<listing id>&title=<title>: an appeal from a removed
// listing (dashboard or listing page). Starts the form for it.
function appealDraft(searchParams) {
  const listingId = searchParams.get('appeal')
  if (!listingId) return null
  const title = searchParams.get('title') ?? 'my listing'
  return {
    topic: 'A listing or trade',
    message: `Appeal for my removed listing “${title}” (${listingId}):\n\n`,
  }
}

function SignedInContact({ userId }) {
  const [searchParams] = useSearchParams()
  const appeal = appealDraft(searchParams)
  const [items, setItems] = useState(null)
  const [sent, setSent] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let ignore = false
    fetchMySubmissions(userId)
      .then((rows) => !ignore && setItems(rows))
      .catch((error) => {
        console.error(error.cause ?? error)
        if (!ignore) setItems([])
      })
    return () => {
      ignore = true
    }
  }, [userId, version])

  return (
    <>
      <section className="info__section" aria-labelledby="contact-form-heading">
        <h2 className="info__heading" id="contact-form-heading">
          Send us a message
        </h2>
        {sent && (
          <p className="contact-sent" role="status">
            Thanks! Your message is in. We’ll reply below, usually within a couple of days.
          </p>
        )}
        {appeal && (
          <p className="contact-sent" role="status">
            Explain why the listing should go back up. An admin will review it and reply here.
          </p>
        )}
        <ContactForm
          initialTopic={appeal?.topic}
          initialMessage={appeal?.message}
          onSent={() => {
            setSent(true)
            setVersion((n) => n + 1)
          }}
        />
      </section>

      <section className="info__section" aria-labelledby="contact-history-heading">
        <h2 className="info__heading" id="contact-history-heading">
          Your messages and reports
        </h2>
        <Submissions items={items} />
      </section>
    </>
  )
}

// /contact: message the Husky Exchange team, and see their replies. Sending
// needs an account (so we know who to reply to); the page explains that.
function Contact() {
  const { session, user } = useAuth()

  return (
    <>
      <Nav variant={session ? 'app' : 'public'} />

      <main className="container info">
        <div className="info__body">
          <header className="info__header">
            <h1 className="info__title">Contact us</h1>
            <p className="info__lead">
              Questions, problems, or ideas? Send the Husky Exchange team a message. Many answers are
              already on the <Link to="/help">help page</Link>.
            </p>
          </header>

          <p className="info__callout">
            <strong>Is someone in danger?</strong> Call Northeastern University Police (NUPD) at
            617-373-3333, or 911. We can’t respond to emergencies.
          </p>

          <p className="info__callout">
            To report a specific listing or person, use the Report button on their listing, profile,
            or your chat with them. That shows our admins exactly what you’re reporting.
          </p>

          {session ? (
            <SignedInContact userId={user.id} />
          ) : (
            <section className="info__section" aria-labelledby="contact-login-heading">
              <h2 className="info__heading" id="contact-login-heading">
                Log in to send a message
              </h2>
              <p>
                Messages come from your Husky Exchange account, so we know who to reply to. Your replies
                show up on this page.
              </p>
              <div className="info__actions">
                <Link className="btn btn--primary" to="/login" state={{ from: '/contact' }}>
                  Log in
                </Link>
                <Link className="btn btn--secondary" to="/signup">
                  Sign up
                </Link>
              </div>
              <p>
                Can’t log in? <Link to="/forgot-password">Reset your password</Link>, or see{' '}
                <Link to="/help#account">help with your account</Link> if your verification email
                didn’t arrive.
              </p>
            </section>
          )}
        </div>
      </main>
    </>
  )
}

export default Contact
