import { supabase } from '../supabaseClient'

// Notices for sellers, e.g. "Your listing was taken down for review". The
// database creates them (listing_takedowns migration); people can only read
// their own and mark them read.

export const NOTIFICATIONS_READ_EVENT = 'husky:notifications-read'

export async function fetchNotifications(userId, { unreadOnly = false } = {}) {
  let request = supabase
    .from('notifications')
    .select('id, listing_id, kind, title, body, read_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20)
  if (unreadOnly) request = request.is('read_at', null)
  const { data, error } = await request
  if (error) throw error
  return data
}

export async function countUnreadNotifications(userId) {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null)
  if (error) throw error
  return count ?? 0
}

export async function markNotificationsRead(ids) {
  if (!ids.length) return
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
  if (error) throw error
  window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT))
}
