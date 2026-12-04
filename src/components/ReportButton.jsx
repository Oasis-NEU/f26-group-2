import { useState } from 'react'
import { Link } from 'react-router'
import { Flag } from 'lucide-react'

import { useAuth } from '../auth/AuthContext'
import { MAX_REPORT_DETAILS, REPORT_REASONS, fileReport } from '../data/reports'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import './Report.css'

const NOUNS = { listing: 'listing', user: 'person', message: 'message' }

// The form inside the dialog; mounted only while open, so it starts fresh.
function ReportForm({ targetType, targetId, onSent }) {
  const { user } = useAuth()
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!reason) {
      setError('Choose what’s wrong.')
      document.querySelector('input[name="report-reason"]')?.focus()
      return
    }
    if (reason === 'other' && !details.trim()) {
      setError('Tell us what’s wrong so we can look into it.')
      document.getElementById('report-details')?.focus()
      return
    }
    setSending(true)
    setError('')
    try {
      await fileReport({ userId: user.id, targetType, targetId, reason, details })
      onSent()
    } catch (err) {
      console.error(err.cause ?? err)
      setError(err.message)
      setSending(false)
    }
  }

  return (
    <form className="report-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="report-form__group" aria-describedby={error ? 'report-error' : undefined}>
        <legend className="report-form__label">What’s wrong?</legend>
        {REPORT_REASONS.map((option) => (
          <label key={option.value} className="report-reason">
            <input
              type="radio"
              name="report-reason"
              value={option.value}
              checked={reason === option.value}
              onChange={() => {
                setReason(option.value)
                setError('')
              }}
            />
            <span className="report-reason__text">
              <span className="report-reason__label">{option.label}</span>
              <span className="report-reason__hint">{option.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="report-form__group">
        <label className="report-form__label" htmlFor="report-details">
          Details{' '}
          {reason !== 'other' && <span className="report-form__optional">optional</span>}
        </label>
        <textarea
          id="report-details"
          className="text-input report-form__textarea"
          rows={3}
          maxLength={MAX_REPORT_DETAILS}
          placeholder="What happened? Include anything that helps us check."
          value={details}
          onChange={(event) => {
            setDetails(event.target.value)
            setError('')
          }}
        />
        <p className="report-form__hint">
          Only Husky Exchange admins see reports. The person you report isn’t told who reported them.
        </p>
      </div>

      {error && (
        <p className="report-form__error" id="report-error" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" loading={sending} className="report-form__submit">
        {sending ? 'Sending…' : 'Send report'}
      </Button>

      <p className="report-form__status-note">
        You can check your report’s status, and any reply from our admins, on the{' '}
        <Link to="/contact">Contact page</Link>.
      </p>
    </form>
  )
}

/**
 * "Report" link that opens a dialog. targetType: 'listing' | 'user' | 'message'.
 *   <ReportButton targetType="listing" targetId={listing.id} label="Report this listing" />
 */
function ReportButton({ targetType, targetId, label, className = '' }) {
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const noun = NOUNS[targetType]

  return (
    <>
      <button
        className={`report-button ${className}`.trim()}
        type="button"
        onClick={() => {
          setSent(false)
          setOpen(true)
        }}
      >
        <Flag aria-hidden="true" />
        {label ?? `Report this ${noun}`}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{sent ? 'Thanks for reporting' : `Report this ${noun}`}</DialogTitle>
            <DialogDescription>
              {sent
                ? 'An admin will review it. If someone is in danger, contact NUPD at 617-373-3333.'
                : 'Reports go to the Husky Exchange admins, who can remove listings and suspend accounts.'}
            </DialogDescription>
          </DialogHeader>
          {sent ? (
            <>
              <p className="report-form__status-note">
                Follow its status on the <Link to="/contact">Contact page</Link>, under “Your messages and
                reports”.
              </p>
              <Button className="report-form__submit" onClick={() => setOpen(false)}>
                Done
              </Button>
            </>
          ) : (
            open && <ReportForm targetType={targetType} targetId={targetId} onSent={() => setSent(true)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

export default ReportButton
