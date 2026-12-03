import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import searchIcon from '../assets/search-icon.svg'
import './SearchBar.css'

function SearchForm({ size, initialQuery }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [query, setQuery] = useState(initialQuery)

  function handleSubmit(event) {
    event.preventDefault()
    const q = query.trim()
    // On Browse, keep the other filters (category, tag, seller) and just
    // change the search. Anywhere else, start a fresh search.
    const params = new URLSearchParams(location.pathname === '/browse' ? location.search : '')
    if (q) params.set('q', q)
    else params.delete('q')
    const search = params.toString()
    navigate(search ? `/browse?${search}` : '/browse')
  }

  return (
    <form className={`search-bar search-bar--${size}`} role="search" onSubmit={handleSubmit}>
      <img className="search-bar__icon" src={searchIcon} alt="" width="14" height="14" />
      <label className="visually-hidden" htmlFor={`search-${size}`}>
        Search listings
      </label>
      <input
        id={`search-${size}`}
        className="search-bar__input"
        type="search"
        placeholder="Search items, tags, or sellers…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <button className="search-bar__button" type="submit">
        Search
      </button>
    </form>
  )
}

// On Browse the box shows the current search; keying by it refreshes the
// box when the search changes (e.g. a filter chip removed it).
function SearchBar({ size = 'large', defaultValue = '' }) {
  const location = useLocation()
  const urlQuery = location.pathname === '/browse' ? (new URLSearchParams(location.search).get('q') ?? '') : null
  const initialQuery = urlQuery ?? defaultValue
  return <SearchForm key={initialQuery} size={size} initialQuery={initialQuery} />
}

export default SearchBar
