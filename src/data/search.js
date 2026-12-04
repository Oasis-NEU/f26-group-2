// Browse search. Every word typed has to match something about a listing:
// its title, tags, category, condition, pickup spot, or seller's name. That's
// a direct match. A general word also matches the category it belongs to, so
// "couch" still finds other furniture and "concert" finds tickets without an
// exact title. Those related matches are shown after the direct ones.

// Everyday words → the category they mean. Keep each word in one category.
const CATEGORY_WORDS = {
  Textbooks: ['book', 'textbook', 'novel', 'course', 'class', 'notes', 'reader', 'workbook', 'calculator'],
  Furniture: [
    'desk', 'chair', 'table', 'couch', 'sofa', 'futon', 'bed', 'mattress', 'shelf', 'bookshelf',
    'dresser', 'drawer', 'ottoman', 'stool', 'nightstand', 'bench',
  ],
  Electronics: [
    'laptop', 'computer', 'monitor', 'phone', 'iphone', 'ipad', 'tablet', 'headphone', 'earbud',
    'airpod', 'speaker', 'charger', 'cable', 'keyboard', 'mouse', 'tv', 'television', 'camera',
    'console', 'xbox', 'playstation', 'switch', 'tech',
  ],
  Appliances: ['fridge', 'refrigerator', 'microwave', 'kettle', 'toaster', 'blender', 'fan', 'heater', 'vacuum', 'coffee', 'keurig'],
  Clothing: [
    'shirt', 'hoodie', 'sweatshirt', 'jacket', 'coat', 'pants', 'jeans', 'shoe', 'sneaker', 'boot',
    'dress', 'hat', 'clothes', 'apparel',
  ],
  Tickets: ['ticket', 'concert', 'game', 'show', 'event', 'festival', 'seat', 'celtics', 'bruins', 'sox'],
  'Dorm essentials': [
    'dorm', 'lamp', 'rug', 'mirror', 'bin', 'storage', 'hanger', 'bedding', 'sheet', 'pillow',
    'blanket', 'towel', 'curtain', 'decor', 'kitchen', 'pan', 'pot', 'dish', 'mug',
  ],
}

const WORD_TO_CATEGORY = new Map(
  Object.entries(CATEGORY_WORDS).flatMap(([category, words]) => words.map((word) => [word, category])),
)

// Lowercase, no punctuation, so "Calculus:" matches "calculus".
function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}$.\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// "desks" → "desk", "boxes" → "box". Close enough for short searches.
function singular(word) {
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1)
  return word
}

export function searchWords(query) {
  return normalize(query).split(' ').filter(Boolean)
}

// Everything about a listing a search can match, as one lowercase string.
function haystack(listing) {
  return normalize(
    [
      listing.title,
      listing.category,
      listing.condition,
      listing.pickup_spot,
      listing.seller_name,
      ...(listing.tags ?? []),
      listing.price_cents === 0 ? 'free' : '',
    ].join(' '),
  )
}

export const NO_MATCH = 0
export const RELATED = 1
export const DIRECT = 2

// How one word matches: DIRECT when the listing contains it, RELATED when
// it's a general word for the listing's category ("couch" → Furniture).
function wordMatch(text, listing, word) {
  const base = singular(word)
  if (text.includes(word) || text.includes(base)) return DIRECT
  const category = WORD_TO_CATEGORY.get(base) ?? WORD_TO_CATEGORY.get(word)
  return category && listing.category === category ? RELATED : NO_MATCH
}

// DIRECT when every word is in the listing, RELATED when every word matches
// but some only through the category, NO_MATCH otherwise. No words: DIRECT.
export function searchMatch(listing, words) {
  if (!words.length) return DIRECT
  const text = haystack(listing)
  let result = DIRECT
  for (const word of words) {
    const match = wordMatch(text, listing, word)
    if (match === NO_MATCH) return NO_MATCH
    result = Math.min(result, match)
  }
  return result
}

// Sellers whose name matches every word typed, with how many active
// listings each has. Only members' listings carry seller names.
export function matchingSellers(listings, words) {
  if (!words.length) return []
  const byId = new Map()
  for (const listing of listings) {
    if (!listing.seller_id || !listing.seller_name) continue
    const name = normalize(listing.seller_name)
    if (!words.every((word) => name.includes(word))) continue
    const seller = byId.get(listing.seller_id) ?? {
      id: listing.seller_id,
      name: listing.seller_name,
      avatar_url: listing.seller_avatar_url,
      count: 0,
    }
    seller.count += 1
    byId.set(listing.seller_id, seller)
  }
  return [...byId.values()].sort((a, b) => b.count - a.count)
}

// "Did you mean …?" — typo tolerance for searches that find nothing.

// How many typos a search of this length may have and still get a suggestion.
// Short words get fewer, or "car" would suggest "cat".
export function maxTypos(length) {
  if (length <= 2) return 0
  if (length <= 5) return 1
  if (length <= 10) return 2
  return 3
}

// Typos between two strings: letters added, removed, changed, or swapped with
// the next one ("lmap" → "lamp" is one). Stops early once past `limit`.
export function typoDistance(a, b, limit = Infinity) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let before = null
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost)
      if (before && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, before[j - 2] + 1)
      }
      row.push(value)
      rowMin = Math.min(rowMin, value)
    }
    if (rowMin > limit) return limit + 1
    before = prev
    prev = row
  }
  return prev[b.length]
}

// The closest tag or listing title to what was typed, if it's only a few typos
// away. A listing title matches when any run of its words (as many as were
// typed) is close, so "calculs" finds "Calculus: Early Transcendentals".
// Returns { kind: 'tag' | 'listing', value, typos } or null.
export function suggestCorrection(listings, query) {
  const typed = normalize(query)
  const limit = maxTypos(typed.replace(/ /g, '').length)
  if (!limit) return null
  const count = typed.split(' ').length

  let best = null
  function consider(kind, value, text) {
    const typos = typoDistance(typed, text, limit)
    if (typos === 0 || typos > limit) return
    // Fewest typos wins; on a tie, tags beat listings, then shorter names.
    if (
      !best ||
      typos < best.typos ||
      (typos === best.typos && kind === 'tag' && best.kind !== 'tag') ||
      (typos === best.typos && kind === best.kind && value.length < best.value.length)
    ) {
      best = { kind, value, typos }
    }
  }

  const tags = new Set(listings.flatMap((listing) => listing.tags ?? []))
  for (const tag of tags) consider('tag', tag, normalize(tag))

  for (const listing of listings) {
    const words = normalize(listing.title).split(' ').filter(Boolean)
    for (let start = 0; start + count <= words.length; start++) {
      consider('listing', listing.title, words.slice(start, start + count).join(' '))
    }
  }
  return best
}

// The most used tags across these listings, most common first.
export function popularTags(listings, limit = 12) {
  const counts = new Map()
  for (const listing of listings) {
    for (const tag of listing.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag]) => tag)
}
