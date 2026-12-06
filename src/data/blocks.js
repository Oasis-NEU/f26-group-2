import { supabase } from '../supabaseClient'

// Blocking (KAN-59): one blocks row per blocker per person. Members only see
// and change their own rows, so the blocked person is never told. The
// database refuses new conversations, messages and trade offers between two
// people when either has blocked the other (see on_new_conversation and
// on_new_message in supabase/migrations).

// What the database says when a block stops a message, conversation or offer.
export const BLOCKED_ERROR = 'You can’t message this user.'

export function isBlockedError(error) {
  // The database uses a straight apostrophe.
  return error?.message?.replace('\'', '’') === BLOCKED_ERROR
}

// Has the signed-in member blocked this person?
export async function fetchIsBlocked(userId, otherId) {
  const { data, error } = await supabase
    .from('blocks')
    .select('blocked_id')
    .eq('blocker_id', userId)
    .eq('blocked_id', otherId)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function blockUser(userId, otherId) {
  const { error } = await supabase.from('blocks').insert({ blocker_id: userId, blocked_id: otherId })
  // 23505: already blocked (e.g. in another tab).
  if (error && error.code !== '23505') throw new Error('Couldn’t block them. Try again.', { cause: error })
}

export async function unblockUser(userId, otherId) {
  const { error } = await supabase.from('blocks').delete().eq('blocker_id', userId).eq('blocked_id', otherId)
  if (error) throw new Error('Couldn’t unblock them. Try again.', { cause: error })
}

// Everyone the signed-in member has blocked, most recent first, for Profile.
export async function fetchBlockedPeople(userId) {
  const { data, error } = await supabase
    .from('blocks')
    .select('created_at, person:users!blocks_blocked_id_fkey(id, display_name, avatar_url)')
    .eq('blocker_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
    .filter((row) => row.person)
    .map((row) => ({
      id: row.person.id,
      name: row.person.display_name,
      avatar_url: row.person.avatar_url,
    }))
}
