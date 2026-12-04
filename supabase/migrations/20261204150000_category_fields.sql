-- KAN-38: category-specific listing fields, validated on the server too.
--
-- The `size` and `event_date` columns already exist (baseline schema). This
-- adds the rules the Sell form follows, so they also hold for anyone calling
-- the API directly:
--   * size: Clothing only, at most 20 characters (blank becomes null)
--   * event_date: required for Tickets, not allowed on other categories, and
--     not in the past when it's set or changed. "Today" is Boston time, so a
--     ticket for tonight isn't refused after 7pm, when it's tomorrow in UTC.
--   * condition: tickets have none, so it's now optional in the table, but
--     still required for every other category. Existing ticket listings have
--     their condition cleared below.
--
-- The trigger only runs when category, condition, size or event_date are
-- written. A status change from the dashboard doesn't touch them, so older
-- ticket listings saved without a date can still be marked Pending or Sold.
--
-- Messages are written for users; the app shows them as is (code P0001).
-- Safe to run more than once.

-- Removed first so the clean-up below doesn't run it (older tickets have no
-- event date yet and would be refused).
drop trigger if exists listings_category_fields on public.listings;

alter table public.listings alter column condition drop not null;

update public.listings
set condition = null
where category = 'tickets' and condition is not null;

create or replace function public.check_listing_category_fields()
  returns trigger
  language plpgsql
  set search_path to ''
  as $function$
begin
  if new.category = 'tickets' then
    if new.condition is not null then
      raise exception 'Tickets don’t have a condition.';
    end if;
  elsif new.condition is null then
    raise exception 'Choose a condition.';
  end if;

  new.size := nullif(btrim(new.size), '');
  if new.size is not null then
    if new.category <> 'clothing' then
      raise exception 'Size is only for clothing listings.';
    end if;
    if char_length(new.size) > 20 then
      raise exception 'Keep the size to 20 characters.';
    end if;
  end if;

  if new.category = 'tickets' then
    if new.event_date is null then
      raise exception 'Add the date of the event.';
    end if;
    if (tg_op = 'INSERT' or new.event_date is distinct from old.event_date)
       and new.event_date < (now() at time zone 'America/New_York')::date then
      raise exception 'The event date can’t be in the past.';
    end if;
  elsif new.event_date is not null then
    raise exception 'Event dates are only for ticket listings.';
  end if;

  return new;
end $function$;

create trigger listings_category_fields
  before insert or update of category, condition, size, event_date on public.listings
  for each row
  execute function public.check_listing_category_fields();
