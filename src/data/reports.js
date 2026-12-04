import { supabase } from '../supabaseClient'

// Members reporting listings, people, and messages. Admins review them on
// /admin (data/admin.js). Rules live in the reports_and_admin migration.

export const MAX_REPORT_DETAILS = 1000 // reports_details_check

// The report_reason enum, with wording for the form.
export const REPORT_REASONS = [
  { value: 'scam', label: 'Scam or fraud', hint: 'Fake item, asking for payment first, or a suspicious link.' },
  { value: 'prohibited_item', label: 'Item that isn’t allowed', hint: 'Something the Terms don’t allow, like weapons or alcohol.' },
  { value: 'offensive', label: 'Offensive or harassing', hint: 'Hateful, threatening, or inappropriate.' },
  { value: 'other', label: 'Something else', hint: 'Tell us what’s wrong below.' },
]

export const REASON_LABELS = Object.fromEntries(REPORT_REASONS.map((reason) => [reason.value, reason.label]))

// targetType: 'listing' | 'user' | 'message'.
export async function fileReport({ userId, targetType, targetId, reason, details }) {
  const { error } = await supabase.from('reports').insert({
    reporter_id: userId,
    target_type: targetType,
    target_id: targetId,
    reason,
    details: details.trim() || null,
  })
  if (!error) return
  // Database rules raise messages written for users (P0001).
  if (error.code === 'P0001') throw new Error(error.message, { cause: error })
  if (error.code === '23505') {
    throw new Error('You’ve already reported this. Our team will look at it soon.', { cause: error })
  }
  throw new Error('Couldn’t send your report. Try again.', { cause: error })
}

// ── Contact form ────────────────────────────────────────────────────────────
// Messages to the team are stored as reports with target_type 'support', so
// they show up on the admin page next to reports. The admin's note is the
// reply, shown back to the sender on the Contact page.

export const CONTACT_TOPICS = [
  'Account or login',
  'A listing or trade',
  'Safety concern',
  'Suspended account',
  'Bug or idea',
  'Something else',
]

// Room for the "Topic: " prefix within reports_details_check (1000).
export const MAX_CONTACT_MESSAGE = 900

export async function sendContactMessage({ userId, topic, message }) {
  const text = message.trim()
  if (!text) throw new Error('Write a message before sending.')
  const { error } = await supabase.from('reports').insert({
    reporter_id: userId,
    target_type: 'support',
    target_id: null,
    reason: 'other',
    details: `${topic}: ${text}`,
  })
  if (!error) return
  if (error.code === 'P0001') throw new Error(error.message, { cause: error })
  throw new Error('Couldn’t send your message. Try again.', { cause: error })
}

// Everything the user has sent: contact messages and reports, newest first,
// with what happened and the team's reply.
export async function fetchMySubmissions(userId) {
  const { data, error } = await supabase
    .from('reports')
    .select('id, target_type, reason, details, status, admin_note, created_at, resolved_at')
    .eq('reporter_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw new Error('Couldn’t load your messages.', { cause: error })
  return data
}
