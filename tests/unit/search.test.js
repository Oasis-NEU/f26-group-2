import { describe, expect, it } from 'vitest'

import { DIRECT, NO_MATCH, RELATED, matchingSellers, popularTags, searchMatch, searchWords } from '../../src/data/search.js'

const desk = { title: 'IKEA desk', category: 'Furniture', condition: 'Good', pickup_spot: 'Snell Library', tags: ['ikea'], seller_name: 'Jordan Lee', seller_id: 's1', price_cents: 2000 }

describe('searchWords', () => {
  it('lowercases and strips punctuation', () => {
    expect(searchWords('  Calculus:  Book! ')).toEqual(['calculus', 'book'])
  })
  it('returns no words for an empty query', () => {
    expect(searchWords('   ')).toEqual([])
  })
})

describe('searchMatch', () => {
  it('matches every word directly in the title', () => {
    expect(searchMatch(desk, searchWords('ikea desk'))).toBe(DIRECT)
  })
  it('matches a plural to the singular', () => {
    expect(searchMatch(desk, searchWords('desks'))).toBe(DIRECT)
  })
  it('matches a general word through the category as related', () => {
    expect(searchMatch(desk, searchWords('couch'))).toBe(RELATED)
  })
  it('does not match when any word is missing', () => {
    expect(searchMatch(desk, searchWords('ikea laptop'))).toBe(NO_MATCH)
  })
  it('matches everything for an empty search', () => {
    expect(searchMatch(desk, [])).toBe(DIRECT)
  })
  it('matches the seller name and pickup spot', () => {
    expect(searchMatch(desk, searchWords('jordan snell'))).toBe(DIRECT)
  })
})

describe('matchingSellers and popularTags', () => {
  it('counts a matching seller\'s listings', () => {
    const found = matchingSellers([desk, { ...desk }], searchWords('jordan'))
    expect(found).toHaveLength(1)
    expect(found[0].count).toBe(2)
  })
  it('lists the most used tags first', () => {
    const tagged = [{ tags: ['a', 'b'] }, { tags: ['b'] }]
    expect(popularTags(tagged)).toEqual(['b', 'a'])
  })
})
