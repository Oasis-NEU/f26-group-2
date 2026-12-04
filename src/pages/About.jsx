import { Link } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import Nav from '../components/Nav'
import './InfoPage.css'

const STEPS = [
  {
    title: 'Sign up with your school email',
    body: 'Only @northeastern.edu addresses can join, and every account is verified by email. So everyone here is part of the community.',
  },
  {
    title: 'List it or find it',
    body: 'Post an item with photos in a couple of minutes, or browse and search by category, tag, price, or seller.',
  },
  {
    title: 'Message and meet up',
    body: 'Chat in the app, agree on a public spot on campus (or an online transfer for tickets), and pay however you both like.',
  },
]

const REASONS = [
  {
    title: 'Cheaper than new',
    body: 'Textbooks, furniture, and dorm gear passed between students for a fraction of the price.',
  },
  {
    title: 'Less waste',
    body: 'Every move-out season, good stuff gets thrown away. Here it finds a new home on campus instead.',
  },
  {
    title: 'Safer than strangers',
    body: 'Verified students, ratings after every sale, and meetups at public campus spots.',
  },
]

// /about: what Husky Exchange is and who it's for. Public.
function About() {
  const { session } = useAuth()

  return (
    <>
      <Nav variant={session ? 'app' : 'public'} />

      <main className="container info">
        <article className="info__body">
          <header className="info__header">
            <h1 className="info__title">About Husky Exchange</h1>
            <p className="info__lead">
              Husky Exchange is a marketplace just for Northeastern students and alumni. Buy, sell,
              trade, or give away the things you need for life on campus, from people who live
              nearby.
            </p>
          </header>

          <section className="info__section" aria-labelledby="about-how">
            <h2 className="info__heading" id="about-how">
              How it works
            </h2>
            <ol className="info__cards">
              {STEPS.map((step, index) => (
                <li key={step.title} className="info__card">
                  <span className="info__number" aria-hidden="true">
                    {index + 1}
                  </span>
                  <h3 className="info__card-title">{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="info__section" aria-labelledby="about-why">
            <h2 className="info__heading" id="about-why">
              Why students use it
            </h2>
            <ul className="info__cards">
              {REASONS.map((reason) => (
                <li key={reason.title} className="info__card">
                  <h3 className="info__card-title">{reason.title}</h3>
                  <p>{reason.body}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="info__section" aria-labelledby="about-what">
            <h2 className="info__heading" id="about-what">
              What you can do here
            </h2>
            <ul className="info__list">
              <li>List items with up to 8 photos, and mark them pending or sold as things move.</li>
              <li>Offer a trade instead of cash on listings that are open to trades.</li>
              <li>Hand off tickets with an online transfer, no meetup needed.</li>
              <li>Rate each other after a sale, so good buyers and sellers stand out.</li>
              <li>Report anything that looks wrong. Our admins review every report.</li>
            </ul>
          </section>

          <section className="info__section" aria-labelledby="about-who">
            <h2 className="info__heading" id="about-who">
              Who runs it
            </h2>
            <p>
              Husky Exchange is a student project built by a team of Northeastern students. It isn’t
              an official Northeastern University service, and it isn’t run or endorsed by the
              university. We never take a cut and never handle payments: deals are between students.
            </p>
            <p>
              Questions or ideas? <Link to="/help">Read the help page</Link> or{' '}
              <Link to="/contact">send us a message</Link>.
            </p>
          </section>

          <div className="info__actions">
            <Link className="btn btn--primary" to="/browse">
              Browse listings
            </Link>
            {!session && (
              <Link className="btn btn--secondary" to="/signup">
                Sign up
              </Link>
            )}
          </div>
        </article>
      </main>
    </>
  )
}

export default About
