// Ticket event dates (KAN-62). "Today" is Boston's date, the same rule the
// database uses for new tickets (check_listing_category_fields), so a ticket
// stays up through the whole day of the event.

// "2026-12-13" for the given moment (default now) in Boston.
export function bostonToday(now = new Date()) {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

// Is this event date (YYYY-MM-DD, or null for non-tickets) before today?
// Same-format date strings compare correctly as text.
export function isPastEvent(eventDate, now = new Date()) {
  return Boolean(eventDate) && eventDate < bostonToday(now)
}
