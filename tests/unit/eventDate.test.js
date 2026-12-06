import { describe, expect, it } from 'vitest'

import { bostonToday, isPastEvent } from '../../src/utils/eventDate.js'

// 11:30pm in Boston on Dec 13 is already Dec 14 in UTC.
const lateNightBoston = new Date('2026-12-14T04:30:00Z')
// 12:30am in Boston on Dec 14.
const justAfterMidnightBoston = new Date('2026-12-14T05:30:00Z')

describe('bostonToday', () => {
  it('uses Boston’s date, not UTC’s', () => {
    expect(bostonToday(lateNightBoston)).toBe('2026-12-13')
    expect(bostonToday(justAfterMidnightBoston)).toBe('2026-12-14')
  })
  it('handles daylight saving time', () => {
    // 11pm EDT on Jul 4 is 3am UTC on Jul 5.
    expect(bostonToday(new Date('2026-07-05T03:00:00Z'))).toBe('2026-07-04')
  })
})

describe('isPastEvent', () => {
  it('keeps a ticket up for the whole day of the event', () => {
    expect(isPastEvent('2026-12-13', lateNightBoston)).toBe(false)
  })
  it('hides it once the day is over in Boston', () => {
    expect(isPastEvent('2026-12-13', justAfterMidnightBoston)).toBe(true)
  })
  it('keeps future events', () => {
    expect(isPastEvent('2027-01-01', justAfterMidnightBoston)).toBe(false)
  })
  it('ignores listings without an event date', () => {
    expect(isPastEvent(null, justAfterMidnightBoston)).toBe(false)
    expect(isPastEvent(undefined, justAfterMidnightBoston)).toBe(false)
  })
})
