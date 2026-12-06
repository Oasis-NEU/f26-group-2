import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Bell } from 'lucide-react'

import { useAuth } from '../auth/AuthContext'
import { fetchNotifications, markNotificationsRead } from '../data/notifications'
import './DashboardNotices.css'

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/**
 * Unread notices at the top of the seller dashboard, e.g. "Your listing was
 * taken down for review". "Got it" marks them read (and clears the red dot
 * on Dashboard in the nav).
 */
function DashboardNotices() {
  const { user } = useAuth()
  const [notices, setNotices] = useState([])

  useEffect(() => {
    let ignore = false
    fetchNotifications(user.id, { unreadOnly: true })
      .then((rows) => !ignore && setNotices(rows))
      .catch((error) => console.error(error))
    return () => {
      ignore = true
    }
  }, [user.id])

  if (!notices.length) return null

  async function dismiss() {
    const ids = notices.map((notice) => notice.id)
    setNotices([])
    try {
      await markNotificationsRead(ids)
    } catch (error) {
      console.error(error)
    }
  }

  return (
    <section className="notices" aria-labelledby="notices-heading">
      <div className="notices__head">
        <h2 className="notices__title" id="notices-heading">
          <Bell aria-hidden="true" />
          {notices.length === 1 ? 'New notice' : `${notices.length} new notices`}
        </h2>
        <button className="notices__dismiss" type="button" onClick={dismiss}>
          Got it
        </button>
      </div>
      <ul className="notices__list">
        {notices.map((notice) => (
          <li key={notice.id} className={`notice notice--${notice.kind}`}>
            <p className="notice__title">{notice.title}</p>
            <p className="notice__body">{notice.body}</p>
            <p className="notice__meta">
              {formatDate(notice.created_at)}
              {notice.listing_id && (
                <>
                  {' · '}
                  <Link to={`/listings/${notice.listing_id}`}>View listing</Link>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default DashboardNotices
