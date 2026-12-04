-- Admins can post without the 10-listings-a-day limit (for seeding demo data
-- and testing). Everyone else keeps the limit from
-- 20261108210849_listing_daily_post_limit.sql; this only replaces its function.
--
-- It checks the seller's own role: listings are always inserted with
-- seller_id = the logged-in user (row-level security), so this matches
-- public.is_admin() for whoever is posting. Suspended admins don't count.
--
-- Safe to run more than once.

create or replace function public.enforce_listing_post_limit()
  returns trigger
  language plpgsql
  security definer
  set search_path to ''
  as $function$
begin
  if exists (
    select 1
    from public.users
    where id = new.seller_id and role = 'admin' and status = 'active'
  ) then
    return new;
  end if;

  if (
    select count(*)
    from public.listings
    where seller_id = new.seller_id
      and created_at > now() - interval '24 hours'
  ) >= 10 then
    raise exception 'You can post up to 10 listings a day. Try again tomorrow.';
  end if;
  return new;
end $function$;
