-- Security fixes before demo day (found in a security review, reproduced locally).
--
-- 1. Fake sales: a member could insert a listing that was already 'sold' with
--    any user as the buyer, then leave that person a review, so anyone could
--    1-star (or 5-star farm) a profile without a real sale. The "buyer must
--    have contacted you" rule only ran on UPDATE. New listings now always
--    start active with no buyer; marking sold still goes through the existing
--    UPDATE check (on_listing_status_change).
--
-- 2. Backdated timestamps: clients could send their own created_at. Sending
--    2000-01-01 slipped past every rate limit (posts, messages, conversations,
--    reports), and a future date pinned a listing to the top of Browse or a
--    conversation to the top of an inbox. created_at is now always set by the
--    database on insert and can't be changed afterwards.
--
-- 3. The avatars bucket gets the same 5 MB, images-only limits as listing photos.
--
-- Requests from the app carry a user (auth.uid() is set). Direct SQL (the
-- dashboard SQL editor, seed.sql, the service role) has no user and is left
-- alone, so admins and the local seed can still set these fields.
--
-- Trigger names start with "a_" after the table name so they run before the
-- table's other BEFORE triggers (Postgres runs them in name order), which
-- means the rate limits and checks see the corrected values.
--
-- Safe to run more than once.

create or replace function public.force_server_created_at()
  returns trigger
  language plpgsql
  set search_path to ''
  as $function$
begin
  if auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
  end if;
  return new;
end $function$;

create or replace function public.new_listing_defaults()
  returns trigger
  language plpgsql
  set search_path to ''
  as $function$
begin
  if auth.uid() is null then
    return new;
  end if;
  new.status := 'active';
  new.buyer_id := null;
  new.sold_at := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end $function$;

create or replace function public.new_conversation_times()
  returns trigger
  language plpgsql
  set search_path to ''
  as $function$
begin
  if auth.uid() is null then
    return new;
  end if;
  new.created_at := now();
  new.last_message_at := now();
  return new;
end $function$;

-- Listings: new ones start active with no buyer; created_at can't be edited.
drop trigger if exists listings_a_new_defaults on public.listings;
create trigger listings_a_new_defaults
  before insert on public.listings
  for each row execute function public.new_listing_defaults();

drop trigger if exists listings_a_keep_created_at on public.listings;
create trigger listings_a_keep_created_at
  before update on public.listings
  for each row execute function public.force_server_created_at();

-- Conversations: server times (they order the inbox).
drop trigger if exists conversations_a_server_times on public.conversations;
create trigger conversations_a_server_times
  before insert on public.conversations
  for each row execute function public.new_conversation_times();

-- Everything that is rate-limited or sorted by created_at.
drop trigger if exists messages_a_server_created_at on public.messages;
create trigger messages_a_server_created_at
  before insert on public.messages
  for each row execute function public.force_server_created_at();

drop trigger if exists reports_a_server_created_at on public.reports;
create trigger reports_a_server_created_at
  before insert on public.reports
  for each row execute function public.force_server_created_at();

drop trigger if exists reviews_a_server_created_at on public.reviews;
create trigger reviews_a_server_created_at
  before insert on public.reviews
  for each row execute function public.force_server_created_at();

drop trigger if exists trade_offers_a_server_created_at on public.trade_offers;
create trigger trade_offers_a_server_created_at
  before insert on public.trade_offers
  for each row execute function public.force_server_created_at();

-- Avatars: same limits as listing photos (only listing-images had them).
update storage.buckets
set file_size_limit = 5242880, -- 5 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'avatars';
