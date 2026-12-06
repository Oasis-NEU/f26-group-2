-- Admins can delete entries from the listing removal log, so it doesn't pile up.
--
-- Entries for a listing that's still removed or in review are kept: they're
-- open cases, and the log is where admins restore them from. Once a listing
-- is restored or deleted, its entries can go.
-- Safe to run more than once.

grant delete on table public.listing_moderation_log to authenticated;

drop policy if exists "Admins delete closed log entries" on public.listing_moderation_log;
create policy "Admins delete closed log entries" on public.listing_moderation_log
  for delete
  to authenticated
  using (
    public.is_admin()
    and not exists (
      select 1 from public.listings l
      where l.id = listing_moderation_log.listing_id
        and l.moderation_status is not null
    )
  );
