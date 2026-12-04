import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import Nav from '../components/Nav'
import { useScrollToHash } from '../hooks/useScrollToHash'
import './InfoPage.css'
import './Help.css'

// Questions and answers. `a` is plain text (searchable); `link` adds one
// "Go to…" link under the answer.
const TOPICS = [
  {
    id: 'account',
    title: 'Your account',
    items: [
      {
        q: 'Who can join Husky Exchange?',
        a: 'Anyone with a @northeastern.edu email address: current students and alumni. You verify your email when you sign up, so everyone on the site is part of the Northeastern community.',
      },
      {
        q: 'I didn’t get the verification email.',
        a: 'Check your spam or junk folder first. The link expires after 1 hour. On the sign-up confirmation screen, or when you try to log in, you can send a new link (once a minute).',
      },
      {
        q: 'I forgot my password.',
        a: 'On the log in page, choose “Forgot password?” and enter your Northeastern email. We’ll send a link to set a new one.',
        link: { to: '/forgot-password', label: 'Reset your password' },
      },
      {
        q: 'How do I change my name, photo, or description?',
        a: 'Go to your profile from the avatar in the top right. You can change your display name, photo, graduation year, status, and the “About you” text other students see.',
        link: { to: '/profile', label: 'Go to your profile' },
      },
      {
        q: 'How do I delete my account?',
        a: 'At the bottom of your profile page, type DELETE to confirm. This permanently deletes your profile, listings, photos, and messages. Reviews you wrote stay, without your name.',
      },
    ],
  },
  {
    id: 'buying',
    title: 'Buying',
    items: [
      {
        q: 'How do I find something?',
        a: 'Use the search box: it matches titles, tags, categories, and seller names. General words work too, so “couch” finds furniture and “concert” finds tickets. On Browse you can also filter by category, price, condition, payment, pickup spot, and tag.',
        link: { to: '/browse', label: 'Browse listings' },
      },
      {
        q: 'How do I contact a seller?',
        a: 'Open the listing and choose “Message seller”. Your conversation shows up in Messages, and a red dot appears there when you have a new message.',
      },
      {
        q: 'How do I pay?',
        a: 'Payment happens outside Husky Exchange, however you and the seller agree: cash, Venmo, Zelle, Cash App, PayPal, Apple Cash, or a trade. We never handle money. Check the item before you pay.',
      },
      {
        q: 'Where do we meet?',
        a: 'At the general campus spot on the listing, like Snell Library or Curry Student Center. Meet somewhere public, in daylight if you can. Never share your home address or dorm room number. Tickets and other digital items can use “Online transfer” instead.',
      },
    ],
  },
  {
    id: 'selling',
    title: 'Selling',
    items: [
      {
        q: 'How do I post a listing?',
        a: 'Choose “Sell” in the top bar. Add 1 to 8 photos (the first is the cover), a title, description, price (0 for free), category, condition, payment methods, and a pickup spot. Tags help people find it.',
        link: { to: '/sell', label: 'Sell an item' },
      },
      {
        q: 'How do I edit, pause, or remove a listing?',
        a: 'Open your seller dashboard. Edit changes the details and photos. Set the status to Pending to hide it from Browse while you arrange a pickup. Delete removes it for good.',
        link: { to: '/dashboard', label: 'Open your dashboard' },
      },
      {
        q: 'What happens when I mark something as sold?',
        a: 'It comes off Browse and stays on your dashboard until you delete it. You pick who bought it from the people who messaged you, so you can rate each other. Nothing is deleted automatically.',
      },
      {
        q: 'Is there a limit on how much I can post?',
        a: 'There’s a daily limit on new listings to keep spam off the site. If you hit it, try again tomorrow.',
      },
    ],
  },
  {
    id: 'trading',
    title: 'Trading and ratings',
    items: [
      {
        q: 'How do trade offers work?',
        a: 'On listings marked “Open to trades”, choose “Offer a trade”. Offer one of your own listings, describe what you’d trade, and add cash if you like. The offer appears in your messages with the seller, who can accept or decline (and say why or what they’d take instead). You can withdraw an offer while it’s waiting.',
      },
      {
        q: 'How do ratings work?',
        a: 'After a listing is marked sold to you (or you sold it), you and the other person can each rate the other once, 1 to 5 stars with an optional comment. Ratings show on profiles and listing pages, split into “as a seller” and “as a buyer”. They can’t be changed later.',
      },
    ],
  },
  {
    id: 'safety',
    title: 'Staying safe',
    items: [
      {
        q: 'Safety tips for meetups',
        a: 'Meet in a busy public place on campus. Bring a friend if you can. Check the item works before you pay. Don’t pay in advance for something you haven’t seen, and don’t send money for online transfers until you’ve received what you bought. If something feels off, walk away.',
      },
      {
        q: 'What can’t be sold here?',
        a: 'Anything illegal, stolen, counterfeit, or recalled; weapons, drugs, alcohol, tobacco, vapes, or prescription medication; homework or exam answers; live animals; and tickets the event doesn’t allow you to resell. See the Terms for the full list.',
        link: { to: '/terms#prohibited', label: 'Read what you can’t list' },
      },
      {
        q: 'How do I report a listing or a person?',
        a: 'Use “Report this listing” on a listing page, or “Report” on someone’s profile or in your chat with them. Only Husky Exchange admins see reports, and the person isn’t told who reported them. Admins can remove listings and suspend accounts.',
      },
      {
        q: 'What if someone is in danger?',
        a: 'Call Northeastern University Police (NUPD) at 617-373-3333, or 911. Husky Exchange can’t respond to emergencies.',
      },
      {
        q: 'My account is suspended. What can I do?',
        a: 'A suspended account can still log in but can’t post, message, or make offers, and its listings are hidden. If you think it’s a mistake, send us a message from the Contact page.',
        link: { to: '/contact', label: 'Contact us' },
      },
    ],
  },
]

function normalize(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ')
}

// /help: questions and answers, searchable. Public.
function Help() {
  const { session } = useAuth()
  const [query, setQuery] = useState('')
  useScrollToHash()

  const topics = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    if (!words.length) return TOPICS
    return TOPICS.map((topic) => ({
      ...topic,
      items: topic.items.filter((item) => {
        const text = normalize(`${topic.title} ${item.q} ${item.a}`)
        return words.every((word) => text.includes(word))
      }),
    })).filter((topic) => topic.items.length)
  }, [query])

  const searching = query.trim().length > 0
  const matchCount = topics.reduce((sum, topic) => sum + topic.items.length, 0)

  return (
    <>
      <Nav variant={session ? 'app' : 'public'} />

      <main className="container info">
        <div className="info__body">
          <header className="info__header">
            <h1 className="info__title">Help</h1>
            <p className="info__lead">Answers to common questions about using Husky Exchange.</p>
          </header>

          <div className="help-search">
            <label className="help-search__label" htmlFor="help-search">
              Search help
            </label>
            <input
              id="help-search"
              className="text-input help-search__input"
              type="search"
              placeholder="e.g. password, payment, trade"
              aria-describedby="help-search-count"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <p className="help-search__count" id="help-search-count" role="status">
              {searching ? `${matchCount} ${matchCount === 1 ? 'answer' : 'answers'} found` : ''}
            </p>
          </div>

          {!searching && (
            <nav className="help-topics" aria-label="Help topics">
              {TOPICS.map((topic) => (
                <a key={topic.id} className="chip" href={`#${topic.id}`}>
                  {topic.title}
                </a>
              ))}
            </nav>
          )}

          {topics.map((topic) => (
            <section key={topic.id} className="info__section" id={topic.id} aria-labelledby={`${topic.id}-title`}>
              <h2 className="info__heading" id={`${topic.id}-title`}>
                {topic.title}
              </h2>
              <div className="help-items">
                {topic.items.map((item) => (
                  // Open every match while searching, so the answers show.
                  <details key={item.q} className="help-item" open={searching || undefined}>
                    <summary className="help-item__q">{item.q}</summary>
                    <div className="help-item__a">
                      <p>{item.a}</p>
                      {item.link && <Link to={item.link.to}>{item.link.label}</Link>}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          ))}

          {searching && !matchCount && (
            <p className="info__callout">
              Nothing matches “{query}”. Try another word, or <Link to="/contact">send us a message</Link>.
            </p>
          )}

          <p className="info__callout">
            Still stuck? <Link to="/contact">Contact the Husky Exchange team</Link>. If someone is in danger,
            call NUPD at 617-373-3333.
          </p>
        </div>
      </main>
    </>
  )
}

export default Help
