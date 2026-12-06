-- KAN-62: hide ticket listings after the event date.
--
-- 1. Browse and the landing page leave out tickets whose event date is before
--    today (Boston time) with a filter in the query. Logged-out visitors can
--    only read the listing columns granted to them (20261115175142), and a
--    filter needs read access to its column, so they get event_date too.
--    Event dates aren't sensitive: members already see them on listing pages.
--
-- 2. New conversations about a ticket whose event has passed are refused, so
--    opening /messages/new/<id> directly can't get around the hidden button.
--    Conversations that already exist keep working. Same function as in
--    20261206120000_block_new_conversations.sql, plus that check.
--
-- Safe to run more than once.

grant select (event_date) on table public.listings to anon;

create or replace function public.on_new_conversation()
  returns trigger
  language plpgsql
  security definer
  set search_path to ''
  as $function$
declare
  l public.listings;
begin
  select * into l from public.listings where id = new.listing_id;
  if l.id is null or l.status <> 'active' then
    raise exception 'This listing is no longer available.';
  end if;

  if l.event_date < (now() at time zone 'America/New_York')::date then
    raise exception 'This event has passed.';
  end if;

  if exists (select 1 from public.blocks
             where (blocker_id = new.buyer_id and blocked_id = l.seller_id)
                or (blocker_id = l.seller_id and blocked_id = new.buyer_id)) then
    raise exception 'You can''t message this user.';
  end if;

  if (select count(*) from public.conversations
      where buyer_id = new.buyer_id
        and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'You''ve messaged a lot of sellers in the last hour. Try again later.';
  end if;

  new.seller_id := l.seller_id;
  return new;
end $function$;
