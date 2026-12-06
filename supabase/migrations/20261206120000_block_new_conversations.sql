-- KAN-59: blocking.
--
-- Messages and trade offers between blocked users were already refused (see
-- on_new_message), but starting a conversation wasn't checked. A blocked
-- buyer could open a new conversation on another of the blocker's listings:
-- the first message failed, leaving an empty conversation in both inboxes.
-- New conversations now get the same check, with the same message.
--
-- Same function as in 20261127120000_messaging_limits.sql, plus the block
-- check. Safe to run more than once.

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
