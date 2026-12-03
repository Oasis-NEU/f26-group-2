-- Logged-out visitors can see the tags on active listings, so tag search and
-- tag filters on Browse work for everyone (same idea as the cover photos in
-- public_listing_feed). Tags are short public words like "desk" or "ikea".
--
-- Visitors get read access only, and only for tags of active listings.
-- Safe to run more than once.

revoke all on table public.listing_tags from anon;
grant select (listing_id, tag_id) on table public.listing_tags to anon;

drop policy if exists "Visitors can view tags of active listings" on public.listing_tags;
create policy "Visitors can view tags of active listings" on public.listing_tags
  for select
  to anon
  using (exists (
    select 1
    from public.listings l
    where l.id = listing_tags.listing_id
      and l.status = 'active'
  ));

revoke all on table public.tags from anon;
grant select (id, name) on table public.tags to anon;

drop policy if exists "Visitors can read tags" on public.tags;
create policy "Visitors can read tags" on public.tags
  for select
  to anon
  using (true);
