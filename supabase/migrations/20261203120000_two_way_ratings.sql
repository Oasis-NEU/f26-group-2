-- Buyer and seller rate each other after a sale.
--
-- Before: only the buyer could review the seller, once per listing.
-- Now each side of a sale can leave one review (1-5 stars, optional comment):
--   * reviewer_role 'buyer'  = the buyer rating the seller
--   * reviewer_role 'seller' = the seller rating the buyer
--   * reviewee_id            = the person being rated
-- A sale can only be reviewed when the seller recorded who bought it
-- (listings.buyer_id, picked when marking it sold).
--
-- Also:
--   * Marking a listing sold to someone posts a note in their conversation,
--     so the buyer knows they can leave a rating.
--   * The buyer can't be changed once either side has left a review.
--   * user_ratings: everyone's average, overall and split by role.
--
-- Replaces on_new_review and on_listing_status_change from the baseline
-- schema, keeping their checks. Safe to run more than once.

-- Columns ---------------------------------------------------------------

alter table public.reviews
  add column if not exists reviewee_id uuid references public.users (id) on delete cascade;

alter table public.reviews
  add column if not exists reviewer_role text;

-- Existing reviews were all written by buyers about sellers.
update public.reviews
set reviewee_id = seller_id, reviewer_role = 'buyer'
where reviewee_id is null or reviewer_role is null;

alter table public.reviews alter column reviewee_id set not null;
alter table public.reviews alter column reviewer_role set not null;

alter table public.reviews drop constraint if exists reviews_reviewer_role_check;
alter table public.reviews
  add constraint reviews_reviewer_role_check check (reviewer_role in ('buyer', 'seller'));

-- One review per side per sale (was one per sale).
alter table public.reviews drop constraint if exists reviews_listing_id_key;
alter table public.reviews drop constraint if exists reviews_listing_role_key;
alter table public.reviews
  add constraint reviews_listing_role_key unique (listing_id, reviewer_role);

-- A seller deleting their account shouldn't erase what they wrote about
-- their buyers. (Reviews *about* a deleted person still go, via reviewee_id.)
alter table public.reviews alter column seller_id drop not null;
alter table public.reviews drop constraint if exists reviews_seller_id_fkey;
alter table public.reviews
  add constraint reviews_seller_id_fkey
  foreign key (seller_id) references public.users (id) on delete set null;

create index if not exists reviews_reviewee_idx
  on public.reviews using btree (reviewee_id, created_at desc);

-- Review rules ------------------------------------------------------------

create or replace function public.on_new_review()
  returns trigger
  language plpgsql
  security definer
  set search_path to ''
  as $function$
declare
  l public.listings;
begin
  select * into l from public.listings where id = new.listing_id;

  if l.id is null or l.status <> 'sold' then
    raise exception 'You can only review a completed sale.';
  end if;
  if l.buyer_id is null then
    raise exception 'This sale doesn''t have a buyer on Husky Exchange, so it can''t be reviewed.';
  end if;

  if new.reviewer_id is not null and new.reviewer_id = l.buyer_id then
    new.reviewer_role := 'buyer';
    new.reviewee_id := l.seller_id;
  elsif new.reviewer_id is not null and new.reviewer_id = l.seller_id then
    new.reviewer_role := 'seller';
    new.reviewee_id := l.buyer_id;
  else
    raise exception 'Only the buyer and seller can review this sale.';
  end if;

  new.seller_id := l.seller_id;
  new.comment := nullif(btrim(new.comment), '');
  return new;
end $function$;

-- Listing status rules: same as before, plus the two additions above ------

create or replace function public.on_listing_status_change()
  returns trigger
  language plpgsql
  security definer
  set search_path to ''
  as $function$
declare
  conv_id uuid;
begin
  if new.status = 'sold' and old.status is distinct from 'sold' then
    new.sold_at := now();
  end if;

  if old.status = 'sold' and new.status <> 'sold'
     and exists (select 1 from public.reviews where listing_id = new.id) then
    raise exception 'This sale has been reviewed and can no longer be reopened.';
  end if;

  if new.status <> 'sold' then
    new.sold_at  := null;
    new.buyer_id := null;
  end if;

  if new.buyer_id is distinct from old.buyer_id
     and exists (select 1 from public.reviews where listing_id = new.id) then
    raise exception 'This sale has been reviewed, so the buyer can''t be changed.';
  end if;

  -- Buyer must be someone who messaged the seller or made a trade offer
  if new.buyer_id is not null and new.buyer_id is distinct from old.buyer_id
     and not exists (select 1 from public.conversations
                     where listing_id = new.id and buyer_id = new.buyer_id)
     and not exists (select 1 from public.trade_offers
                     where listing_id = new.id and from_user_id = new.buyer_id) then
    raise exception 'The buyer must be someone who contacted you about this listing.';
  end if;

  -- Let the buyer know, in their conversation with the seller.
  if new.status = 'sold' and new.buyer_id is not null
     and new.buyer_id is distinct from old.buyer_id then
    select id into conv_id from public.conversations
    where listing_id = new.id and buyer_id = new.buyer_id;
    if conv_id is not null then
      -- A note that can't be sent (say, one of them blocked the other)
      -- shouldn't stop the sale from being recorded.
      begin
        insert into public.messages (conversation_id, sender_id, body)
        values (conv_id, new.seller_id,
                'Marked “' || left(new.title, 80) || '” as sold to you. You can now rate each other from this conversation.');
      exception when others then
        null;
      end;
    end if;
  end if;

  return new;
end $function$;

-- Ratings -----------------------------------------------------------------

-- Everyone's average rating: overall, as a seller (rated by buyers), and as a
-- buyer (rated by sellers). security_invoker: it shows only what the viewer
-- may read in reviews (any signed-in member).
create or replace view public.user_ratings with (security_invoker = true) as
select
  reviewee_id as user_id,
  round(avg(stars), 1) as avg_rating,
  count(*)::integer as review_count,
  round(avg(stars) filter (where reviewer_role = 'buyer'), 1) as seller_avg,
  (count(*) filter (where reviewer_role = 'buyer'))::integer as seller_count,
  round(avg(stars) filter (where reviewer_role = 'seller'), 1) as buyer_avg,
  (count(*) filter (where reviewer_role = 'seller'))::integer as buyer_count
from public.reviews
group by reviewee_id;

revoke all on public.user_ratings from anon, authenticated;
grant select on public.user_ratings to authenticated;

-- The older seller-only view keeps working: only buyers' reviews of sellers.
create or replace view public.seller_ratings with (security_invoker = true) as
select
  seller_id,
  round(avg(stars), 1) as avg_rating,
  (count(*))::integer as review_count
from public.reviews
where reviewer_role = 'buyer'
group by seller_id;
