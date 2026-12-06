import { supabase } from '../supabaseClient'

// The admin page's data. The database only lets admins read every report and
// run these actions (reports_and_admin migration); this file just asks.

function readableError(error, fallback) {
  if (error?.code === 'P0001') return new Error(error.message, { cause: error })
  return new Error(fallback, { cause: error })
}

// The signed-in user's role and status ('member' / 'admin', 'active' / 'suspended').
export async function fetchMyAccount(userId) {
  const { data, error } = await supabase.from('users').select('role, status').eq('id', userId).single()
  if (error) throw error
  return data
}

function coverOf(listing) {
  const images = [...(listing?.listing_images ?? [])].sort((a, b) => a.position - b.position)
  return images[0]?.url ?? null
}

// Reports, newest first, each with what was reported. show: 'open' | 'closed' | 'all'.
// kind: 'reports' (listings, accounts, messages) or 'contact' (Contact-page
// messages, stored as target_type 'support').
export async function fetchReports(show = 'open', kind = 'reports') {
  let request = supabase
    .from('reports')
    .select(
      `id, target_type, target_id, reason, details, status, admin_note, created_at, resolved_at,
       reporter:users!reports_reporter_id_fkey(id, display_name),
       resolver:users!reports_resolved_by_fkey(display_name)`,
    )
    .order('created_at', { ascending: false })
    .limit(200)
  if (show === 'open') request = request.eq('status', 'open')
  if (show === 'closed') request = request.neq('status', 'open')
  request = kind === 'contact' ? request.eq('target_type', 'support') : request.neq('target_type', 'support')
  const { data: reports, error } = await request
  if (error) throw readableError(error, 'Couldn’t load reports.')

  // Load the reported things in three batches.
  const idsOf = (type) => [...new Set(reports.filter((r) => r.target_type === type).map((r) => r.target_id))]
  const listingIds = idsOf('listing')
  const userIds = idsOf('user')
  const messageIds = idsOf('message')

  const [listings, users, messages] = await Promise.all([
    listingIds.length
      ? supabase
          .from('listings')
          .select('id, title, status, seller_id, seller:users!listings_seller_id_fkey(id, display_name, status), listing_images(url, position)')
          .in('id', listingIds)
      : { data: [] },
    userIds.length
      ? supabase.from('users').select('id, display_name, avatar_url, status, role').in('id', userIds)
      : { data: [] },
    messageIds.length
      ? supabase
          .from('messages')
          .select('id, body, created_at, conversation_id, sender:users!messages_sender_id_fkey(id, display_name, status)')
          .in('id', messageIds)
      : { data: [] },
  ])
  for (const result of [listings, users, messages]) {
    if (result.error) throw readableError(result.error, 'Couldn’t load what was reported.')
  }

  const byId = new Map([
    ...listings.data.map((row) => [`listing:${row.id}`, { ...row, cover_url: coverOf(row), image_urls: (row.listing_images ?? []).map((i) => i.url) }]),
    ...users.data.map((row) => [`user:${row.id}`, row]),
    ...messages.data.map((row) => [`message:${row.id}`, row]),
  ])

  // How many open reports each thing has, so repeat reports stand out.
  const openCounts = new Map()
  for (const report of reports) {
    if (report.status !== 'open') continue
    const key = `${report.target_type}:${report.target_id}`
    openCounts.set(key, (openCounts.get(key) ?? 0) + 1)
  }

  return reports.map((report) => {
    const key = `${report.target_type}:${report.target_id}`
    return { ...report, target: byId.get(key) ?? null, open_count: openCounts.get(key) ?? 0 }
  })
}

// What's waiting: open reports, unanswered contact messages, suspended accounts.
export async function fetchAdminCounts() {
  const openOf = (filter) =>
    filter(supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'))
  const [openReports, openMessages, suspended, inReview] = await Promise.all([
    openOf((request) => request.neq('target_type', 'support')),
    openOf((request) => request.eq('target_type', 'support')),
    supabase.from('users').select('id', { count: 'exact', head: true }).eq('status', 'suspended'),
    supabase.from('listings').select('id', { count: 'exact', head: true }).eq('moderation_status', 'in_review'),
  ])
  for (const result of [openReports, openMessages, suspended, inReview]) if (result.error) throw result.error
  return {
    openReports: openReports.count ?? 0,
    openMessages: openMessages.count ?? 0,
    suspended: suspended.count ?? 0,
    inReview: inReview.count ?? 0,
  }
}

// Fired on window after an admin closes something, so the nav's red dot on
// "Admin" updates right away.
export const ADMIN_CHANGED_EVENT = 'husky:admin-changed'

// Close a report without acting on it.
export async function dismissReport(reportId, note) {
  const { error } = await supabase
    .from('reports')
    .update({ status: 'dismissed', admin_note: note.trim() || null })
    .eq('id', reportId)
  if (error) throw readableError(error, 'Couldn’t dismiss the report.')
}

// Suspend or restore an account. Suspending closes their open reports.
// Returns how many reports were closed.
export async function setUserStatus(userId, status, note = '') {
  const { data, error } = await supabase.rpc('admin_set_user_status', {
    p_user: userId,
    p_status: status,
    p_note: note.trim() || null,
  })
  if (error) throw readableError(error, 'Couldn’t change the account.')
  return data
}

// ── Listing take-downs (listing_takedowns migration) ─────────────────────────
// Nothing is deleted: a taken-down listing is hidden and "in review"; a
// removed one stays hidden with its reason, and can be restored. Each step is
// logged and the seller gets a notification.

// Hide a listing while an admin reviews it. The note is optional (the seller sees it).
export async function takeDownListing(listingId, note = '') {
  const { error } = await supabase.rpc('admin_take_down_listing', {
    p_listing: listingId,
    p_reason: note.trim() || null,
  })
  if (error) throw readableError(error, 'Couldn’t take the listing down.')
}

// Remove a listing. A reason is required; the seller sees it. Also closes
// the listing's open reports. Returns how many reports were closed.
export async function removeListing(listing, reason) {
  if (!reason?.trim()) throw new Error('Add a reason before removing the listing. The seller will see it.')
  const { data, error } = await supabase.rpc('admin_remove_listing', {
    p_listing: listing.id,
    p_note: reason.trim(),
  })
  if (error) throw readableError(error, 'Couldn’t remove the listing.')
  return data
}

// Put a taken-down or removed listing back up. The note is optional.
export async function restoreListing(listingId, note = '') {
  const { error } = await supabase.rpc('admin_restore_listing', {
    p_listing: listingId,
    p_note: note.trim() || null,
  })
  if (error) throw readableError(error, 'Couldn’t restore the listing.')
}

// Listings waiting for a decision (taken down, in review), oldest first.
export async function fetchListingsInReview() {
  const { data, error } = await supabase
    .from('listings')
    .select(
      `id, title, description, price_cents, is_free, category, condition, status, campus_area, created_at,
       moderation_status, moderation_reason, moderated_at,
       listing_images(url, position), listing_tags(tags(name)),
       seller:users!listings_seller_id_fkey(id, display_name, avatar_url, status),
       moderator:users!listings_moderated_by_fkey(display_name)`,
    )
    .eq('moderation_status', 'in_review')
    .order('moderated_at', { ascending: true })
  if (error) throw readableError(error, 'Couldn’t load listings in review.')
  return data
}

// The moderation log, newest first: every take-down, removal, and restore,
// with the listing's current state (so removed ones can be restored).
export async function fetchModerationLog(action = 'all') {
  let request = supabase
    .from('listing_moderation_log')
    .select(
      `id, listing_id, listing_title, action, reason, created_at,
       admin:users!listing_moderation_log_admin_id_fkey(display_name),
       seller:users!listing_moderation_log_seller_id_fkey(id, display_name),
       listing:listings(id, moderation_status)`,
    )
    .order('created_at', { ascending: false })
    .limit(200)
  if (action !== 'all') request = request.eq('action', action)
  const { data, error } = await request
  if (error) throw readableError(error, 'Couldn’t load the log.')
  return data
}

// Delete one log entry. The database keeps entries for listings that are
// still removed or in review (it returns no row for those).
export async function deleteLogEntry(entryId) {
  const { data, error } = await supabase.from('listing_moderation_log').delete().eq('id', entryId).select('id')
  if (error) throw readableError(error, 'Couldn’t delete the entry.')
  if (!data.length) {
    throw new Error('This entry is for a listing that’s still removed or in review, so it’s kept. Restore or delete the listing first.')
  }
}

// Delete every log entry older than `days` days. Entries for listings still
// removed or in review are skipped. Returns how many were deleted.
export async function deleteLogEntriesOlderThan(days) {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await supabase
    .from('listing_moderation_log')
    .delete()
    .lt('created_at', cutoff)
    .select('id')
  if (error) throw readableError(error, 'Couldn’t clear the log.')
  return data.length
}

// Accounts by name, or the suspended ones when there's no search.
export async function searchUsers(query) {
  let request = supabase
    .from('users')
    .select('id, display_name, avatar_url, status, role, created_at')
    .order('display_name')
    .limit(50)
  const q = query.trim()
  if (q) request = request.ilike('display_name', `%${q.replace(/[%_]/g, '\\$&')}%`)
  else request = request.eq('status', 'suspended')
  const { data, error } = await request
  if (error) throw readableError(error, 'Couldn’t load accounts.')
  return data
}

// ── Evidence for one report ─────────────────────────────────────────────────
// What an admin needs to judge a report: the actual listing, profile, or
// conversation, not just the reporter's words. Admins can read these through
// the database's admin rules; nobody else can read other people's chats.

const PERSON = 'id, display_name, avatar_url, status'

// One conversation with its listing, both people, and its messages (oldest first).
async function fetchThread(conversationId) {
  const [conversation, messages] = await Promise.all([
    supabase
      .from('conversations')
      .select(
        `id, buyer_id, seller_id, listing:listings(id, title),
         buyer:users!conversations_buyer_id_fkey(${PERSON}),
         seller:users!conversations_seller_id_fkey(${PERSON})`,
      )
      .eq('id', conversationId)
      .maybeSingle(),
    supabase
      .from('messages')
      .select('id, sender_id, body, created_at, offer_event')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(300),
  ])
  if (conversation.error) throw conversation.error
  if (messages.error) throw messages.error
  if (!conversation.data) return null
  return { ...conversation.data, messages: messages.data }
}

// Conversations between two people, either of them buying.
async function fetchThreadsBetween(a, b) {
  const { data, error } = await supabase
    .from('conversations')
    .select('id')
    .or(`and(buyer_id.eq.${a},seller_id.eq.${b}),and(buyer_id.eq.${b},seller_id.eq.${a})`)
    .order('last_message_at', { ascending: false })
    .limit(5)
  if (error) throw error
  const threads = await Promise.all(data.map((row) => fetchThread(row.id)))
  return threads.filter(Boolean)
}

/**
 * The evidence for a report:
 *   listing → { listing } with all photos, description, tags
 *   user    → { profile, listings, threads } threads = their chats with the reporter
 *   message → { thread, messageId } the whole conversation it's in
 * Pieces are null when they've been deleted.
 */
export async function fetchReportContext(report) {
  try {
    if (report.target_type === 'listing') {
      const { data, error } = await supabase
        .from('listings')
        .select(
          `id, title, description, price_cents, is_free, category, condition, status, campus_area, created_at,
           listing_images(url, position), listing_tags(tags(name)),
           seller:users!listings_seller_id_fkey(${PERSON})`,
        )
        .eq('id', report.target_id)
        .maybeSingle()
      if (error) throw error
      return { listing: data }
    }

    if (report.target_type === 'user') {
      const reporterId = report.reporter?.id
      const [profile, listings, threads] = await Promise.all([
        supabase
          .from('users')
          .select('id, display_name, avatar_url, bio, status, role, affiliation, grad_year, created_at')
          .eq('id', report.target_id)
          .maybeSingle(),
        supabase
          .from('listings')
          .select('id, title, status, price_cents, is_free, created_at, listing_images(url, position)')
          .eq('seller_id', report.target_id)
          .order('created_at', { ascending: false })
          .limit(12),
        reporterId ? fetchThreadsBetween(reporterId, report.target_id) : [],
      ])
      if (profile.error) throw profile.error
      if (listings.error) throw listings.error
      return { profile: profile.data, listings: listings.data, threads }
    }

    if (report.target_type === 'message') {
      const conversationId = report.target?.conversation_id
      return { thread: conversationId ? await fetchThread(conversationId) : null, messageId: report.target_id }
    }
    return {}
  } catch (error) {
    throw readableError(error, 'Couldn’t load the details for this report.')
  }
}
