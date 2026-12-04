import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import ListingCard from '../components/ListingCard'
import Nav from '../components/Nav'
import SearchBar from '../components/SearchBar'
import TagChip from '../components/TagChip'
import { fetchListings } from '../data/listings'
import { CATEGORIES, CONDITIONS, PAYMENT_METHODS } from '../data/sampleListings'
import {
  DIRECT,
  NO_MATCH,
  matchingSellers,
  popularTags,
  searchMatch,
  searchWords,
  suggestCorrection,
} from '../data/search'
import { ONLINE_PICKUP } from '../data/sellOptions'
import { getInitials } from '../utils/initials'
import './HomeFeed.css'

// Cards shown at first, and how many more each "Load more" adds.
const PAGE_SIZE = 24

const SORTS = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
}

function toggle(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

function CheckboxGroup({ legend, options, selected, onChange }) {
  if (!options.length) return null
  return (
    <fieldset className="filter-group">
      <legend className="filter-group__label">{legend}</legend>
      {options.map((option) => (
        <label key={option} className="checkbox">
          <input
            type="checkbox"
            checked={selected.includes(option)}
            onChange={() => onChange(toggle(selected, option))}
          />
          <span className="checkbox__box" aria-hidden="true" />
          {option}
        </label>
      ))}
    </fieldset>
  )
}

// "Sellers named jordan": pick one to see only their listings.
function SellerMatches({ sellers, query, onPick }) {
  if (!sellers.length) return null
  return (
    <section className="seller-matches" aria-labelledby="seller-matches-heading">
      <h2 className="seller-matches__title" id="seller-matches-heading">
        Sellers matching “{query}”
      </h2>
      <ul className="seller-matches__list">
        {sellers.map((seller) => (
          <li key={seller.id} className="seller-match">
            <button className="seller-match__pick" type="button" onClick={() => onPick(seller.id)}>
              <span className="seller-match__avatar" aria-hidden="true">
                {seller.avatar_url ? <img src={seller.avatar_url} alt="" /> : getInitials(seller.name)}
              </span>
              <span className="seller-match__text">
                <span className="seller-match__name">{seller.name}</span>
                <span className="seller-match__meta">
                  See only their {seller.count} {seller.count === 1 ? 'listing' : 'listings'}
                </span>
              </span>
            </button>
            <Link className="seller-match__profile" to={`/users/${seller.id}`}>
              Profile<span className="visually-hidden"> of {seller.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function HomeFeed() {
  const [searchParams, setSearchParams] = useSearchParams()
  const category = searchParams.get('category') ?? 'All'
  const query = searchParams.get('q') ?? ''
  const tag = searchParams.get('tag') ?? ''
  const sellerId = searchParams.get('seller') ?? ''

  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [conditions, setConditions] = useState([])
  const [payments, setPayments] = useState([])
  const [pickups, setPickups] = useState([])
  const [sort, setSort] = useState('newest')

  // How many matching listings are on screen. Any filter or sort change
  // starts back at one page; `key` records which filters the count is for.
  const filterKey = JSON.stringify([category, query, tag, sellerId, minPrice, maxPrice, conditions, payments, pickups, sort])
  const [page, setPage] = useState({ key: filterKey, count: PAGE_SIZE })
  const visibleCount = page.key === filterKey ? page.count : PAGE_SIZE

  const [allListings, setAllListings] = useState([])
  // 'loading' | 'ready' | 'error'
  const [loadState, setLoadState] = useState('loading')
  const { session } = useAuth()
  const member = Boolean(session)

  // Anyone can load the feed. For logged-out visitors, the database only
  // returns card info and tags for active listings (see the public_listing_feed
  // and public_listing_tags migrations). Members also get seller names.
  useEffect(() => {
    let ignore = false
    fetchListings({ member })
      .then((rows) => {
        if (ignore) return
        setAllListings(rows)
        setLoadState('ready')
      })
      .catch((error) => {
        console.error(error)
        if (!ignore) setLoadState('error')
      })
    return () => {
      ignore = true
    }
  }, [member])

  // URL filters (shareable): q, category, tag, seller.
  function setParam(name, value) {
    const params = new URLSearchParams(searchParams)
    if (value) params.set(name, value)
    else params.delete(name)
    setSearchParams(params)
  }

  function pickSeller(id) {
    const params = new URLSearchParams(searchParams)
    params.set('seller', id)
    params.delete('q')
    setSearchParams(params)
  }

  function clearAll() {
    setSearchParams(new URLSearchParams())
    setMinPrice('')
    setMaxPrice('')
    setConditions([])
    setPayments([])
    setPickups([])
  }

  const words = useMemo(() => searchWords(query), [query])

  // Pickup spots that listings actually use, with Online transfer last.
  const pickupOptions = useMemo(() => {
    const spots = [...new Set(allListings.map((listing) => listing.pickup_spot).filter(Boolean))]
    return spots.sort((a, b) => (a === ONLINE_PICKUP) - (b === ONLINE_PICKUP) || a.localeCompare(b))
  }, [allListings])

  const tagOptions = useMemo(() => popularTags(allListings), [allListings])
  const sellers = useMemo(
    () => (member && !sellerId ? matchingSellers(allListings, words) : []),
    [member, sellerId, allListings, words],
  )
  const sellerName = sellerId
    ? (allListings.find((listing) => listing.seller_id === sellerId)?.seller_name ?? 'this seller')
    : ''

  // Listings that pass every filter except the search words. The search runs
  // on these, and "Did you mean" suggestions come only from these, so a
  // suggestion never leads to zero results because of another filter.
  const pool = useMemo(() => {
    const min = minPrice === '' ? null : Number(minPrice) * 100
    const max = maxPrice === '' ? null : Number(maxPrice) * 100

    return allListings.filter((listing) => {
      if (category === 'Free' ? listing.price_cents !== 0 : category !== 'All' && listing.category !== category) return false
      if (sellerId && listing.seller_id !== sellerId) return false
      if (tag && !listing.tags.includes(tag)) return false
      if (min !== null && listing.price_cents < min) return false
      if (max !== null && listing.price_cents > max) return false
      if (conditions.length && !conditions.includes(listing.condition)) return false
      if (payments.length && !payments.some((p) => listing.payment_methods.includes(p))) return false
      if (pickups.length && !pickups.includes(listing.pickup_spot)) return false
      return true
    })
  }, [allListings, category, sellerId, tag, minPrice, maxPrice, conditions, payments, pickups])

  const listings = useMemo(() => {
    const matchOf = new Map()
    const filtered = pool.filter((listing) => {
      const match = searchMatch(listing, words)
      if (match === NO_MATCH) return false
      matchOf.set(listing.id, match)
      return true
    })

    let sorted = filtered
    if (sort === 'oldest') sorted = [...filtered].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    if (sort === 'price-asc') sorted = [...filtered].sort((a, b) => a.price_cents - b.price_cents)
    if (sort === 'price-desc') sorted = [...filtered].sort((a, b) => b.price_cents - a.price_cents)

    // Direct matches first, then related ones (same category), each in the
    // chosen sort order.
    const direct = sorted.filter((listing) => matchOf.get(listing.id) === DIRECT)
    const related = sorted
      .filter((listing) => matchOf.get(listing.id) !== DIRECT)
      .map((listing) => ({ ...listing, related: true }))
    return [...direct, ...related]
  }, [pool, words, sort])

  // "Did you mean …?" when the search has no exact matches but is a few typos
  // away from a tag or listing title.
  const hasDirectMatch = listings.some((listing) => !listing.related)
  const suggestion = useMemo(
    () => (query && loadState === 'ready' && !hasDirectMatch ? suggestCorrection(pool, query) : null),
    [query, loadState, hasDirectMatch, pool],
  )

  // A tag suggestion becomes the tag filter; a listing suggestion becomes the search.
  function acceptSuggestion() {
    const params = new URLSearchParams(searchParams)
    if (suggestion.kind === 'tag') {
      params.set('tag', suggestion.value)
      params.delete('q')
    } else {
      params.set('q', suggestion.value)
    }
    setSearchParams(params)
  }

  const relatedCategories = [...new Set(listings.filter((listing) => listing.related).map((listing) => listing.category))]
    .join(', ')

  // Everything currently narrowing the results, each removable.
  const active = [
    query && { key: 'q', label: `“${query}”`, remove: () => setParam('q', '') },
    category !== 'All' && { key: 'category', label: category, remove: () => setParam('category', '') },
    tag && { key: 'tag', label: `#${tag}`, remove: () => setParam('tag', '') },
    sellerId && { key: 'seller', label: `Seller: ${sellerName}`, remove: () => setParam('seller', '') },
    minPrice !== '' && { key: 'min', label: `From $${minPrice}`, remove: () => setMinPrice('') },
    maxPrice !== '' && { key: 'max', label: `Up to $${maxPrice}`, remove: () => setMaxPrice('') },
    ...conditions.map((value) => ({ key: `c-${value}`, label: value, remove: () => setConditions(toggle(conditions, value)) })),
    ...payments.map((value) => ({ key: `p-${value}`, label: value, remove: () => setPayments(toggle(payments, value)) })),
    ...pickups.map((value) => ({ key: `l-${value}`, label: value, remove: () => setPickups(toggle(pickups, value)) })),
  ].filter(Boolean)

  let results
  if (loadState === 'loading') {
    results = <p className="feed__empty">Loading listings…</p>
  } else if (loadState === 'error') {
    results = <p className="feed__empty">Couldn’t load listings. Refresh the page to try again.</p>
  } else if (listings.length) {
    results = (
      <>
        <div className="listing-grid">
          {listings.slice(0, visibleCount).map((listing, index) => (
            <Fragment key={listing.id}>
              {/* Divider before the first related result. */}
              {listing.related && !listings[index - 1]?.related && (
                <p className="feed__related">
                  {index === 0
                    ? `No exact matches for “${query}”. Related listings in ${relatedCategories}:`
                    : `More in ${relatedCategories}`}
                </p>
              )}
              <ListingCard listing={listing} />
            </Fragment>
          ))}
        </div>
        {listings.length > PAGE_SIZE && (
          <div className="feed__more">
            <p className="feed__shown" role="status">
              Showing {Math.min(visibleCount, listings.length)} of {listings.length}
            </p>
            {visibleCount < listings.length && (
              <button
                className="btn btn--secondary"
                type="button"
                onClick={() => setPage({ key: filterKey, count: visibleCount + PAGE_SIZE })}
              >
                Load more
              </button>
            )}
          </div>
        )}
      </>
    )
  } else {
    results = (
      <div className="feed__empty feed__empty--none">
        <p>{query ? `No listings match “${query}”.` : 'No listings match these filters.'}</p>
        <p className="feed__hint">
          Try a general word like furniture, textbooks, or tickets, or remove a filter.
        </p>
        {active.length > 0 && (
          <button className="btn btn--secondary" type="button" onClick={clearAll}>
            Clear all filters
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      <Nav variant={member ? 'app' : 'public'} />

      <div className="container chips-row" role="toolbar" aria-label="Categories">
        {['All', ...CATEGORIES].map((name) => (
          <button
            key={name}
            type="button"
            className={`chip${category === name ? ' chip--active' : ''}`}
            aria-pressed={category === name}
            onClick={() => setParam('category', name === 'All' ? '' : name)}
          >
            {name}
          </button>
        ))}
      </div>

      <main className="container feed-layout">
        <details className="filters" open>
          <summary className="filters__title">Filters</summary>

          <fieldset className="filter-group">
            <legend className="filter-group__label">Price</legend>
            <div className="price-inputs">
              <label className="visually-hidden" htmlFor="price-min">
                Minimum price
              </label>
              <input
                id="price-min"
                className="text-input"
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="Min"
                value={minPrice}
                onChange={(event) => setMinPrice(event.target.value)}
              />
              <label className="visually-hidden" htmlFor="price-max">
                Maximum price
              </label>
              <input
                id="price-max"
                className="text-input"
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="Max"
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value)}
              />
            </div>
          </fieldset>

          {tagOptions.length > 0 && (
            <fieldset className="filter-group">
              <legend className="filter-group__label">Popular tags</legend>
              <div className="tag-options">
                {tagOptions.map((name) => (
                  <TagChip key={name} active={tag === name} onClick={() => setParam('tag', tag === name ? '' : name)}>
                    #{name}
                  </TagChip>
                ))}
              </div>
            </fieldset>
          )}

          <CheckboxGroup legend="Condition" options={CONDITIONS} selected={conditions} onChange={setConditions} />
          <CheckboxGroup legend="Payment" options={PAYMENT_METHODS} selected={payments} onChange={setPayments} />
          <CheckboxGroup legend="Pickup location" options={pickupOptions} selected={pickups} onChange={setPickups} />
        </details>

        <section className="feed" aria-label="Listings">
          {!member && (
            <>
              {/* The signed-in nav has its own search box; this one is for visitors. */}
              <SearchBar size="compact" />
              <p className="feed__notice">
                <Link to="/login">Log in</Link> with your Northeastern email to see details, search by
                seller, and message sellers.
              </p>
            </>
          )}

          <SellerMatches sellers={sellers} query={query} onPick={pickSeller} />

          {active.length > 0 && (
            <div className="active-filters" role="group" aria-label="Active filters">
              {active.map((item) => (
                <TagChip key={item.key} onRemove={item.remove}>
                  {item.label}
                </TagChip>
              ))}
              <button className="active-filters__clear" type="button" onClick={clearAll}>
                Clear all
              </button>
            </div>
          )}

          {suggestion && (
            <p className="feed__suggestion">
              Did you mean{' '}
              <button className="feed__suggestion-link" type="button" onClick={acceptSuggestion}>
                “{suggestion.kind === 'tag' ? `#${suggestion.value}` : suggestion.value}”
              </button>
              ?
            </p>
          )}

          <div className="feed__head">
            <p className="feed__count" role="status">
              {listings.length} {listings.length === 1 ? 'listing' : 'listings'}
              {sellerId && ` from ${sellerName}`}
            </p>
            <label className="visually-hidden" htmlFor="sort">
              Sort by
            </label>
            <select id="sort" className="sort-select" value={sort} onChange={(event) => setSort(event.target.value)}>
              {Object.entries(SORTS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {results}
        </section>
      </main>
    </>
  )
}

export default HomeFeed
