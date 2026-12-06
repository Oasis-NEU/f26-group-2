-- Listing take-downs, reviews, and a removal log.
--
-- Admins no longer delete listings outright:
--   1. Take down: the listing is hidden from Browse and marked "in review".
--      The seller gets a notification.
--   2. Review (admin page): put it back up, or remove it. Removing needs a
--      reason, which the seller sees. A removed listing is kept (hidden), not
--      deleted, so it can be restored if the seller makes a good case.
--   3. Every take-down, removal, and restore is written to
--      listing_moderation_log with the reason and the admin.
--
-- listings.moderation_status: null (normal), 'in_review', or 'removed'. It's
-- separate from the seller's own status (active / pending / sold).
--
-- Also replaces admin_remove_listing (reports_and_admin) so it removes the
-- same way, with a required reason, instead of deleting.
-- Safe to run more than once.

-- Listing columns ------------------------------------------------------------

alter table public.listings add column if not exists moderation_status text;
alter table public.listings add column if not exists moderation_reason text;
alter table public.listings add column if not exists moderated_at timestamp with time zone;
alter table public.listings add column if not exists moderated_by uuid
  references public.users (id) on delete set null;

alter table public.listings drop constraint if exists listings_moderation_status_check;
alter table public.listings
  add constraint listings_moderation_status_check
  check (moderation_status in ('in_review', 'removed'));

alter table public.listings drop constraint if exists listings_moderation_reason_check;
alter table public.listings
  add constraint listings_moderation_reason_check
  check (char_length(moderation_reason) <= 1000);

create index if not exists listings_moderation_idx
  on public.listings using btree (moderation_status, moderated_at desc)
  where moderation_status is not null;

-- Only admins (through the functions below) change moderation; sellers can't
-- clear it themselves or delete a listing that's under review or removed.
create or replace function public.protect_listing_moderation()
  returns trigger
  language plpgsql
  security definer
  set search_path to ''
  as $function$
begin
  if public.is_admin() then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    if old.moderation_status is not null then
      raise exception 'This listing is under review or was removed by an admin, so it can’t be deleted. Contact us if you have questions.';
    end if;
    return old;
  end if;

  new.moderation_status := old.moderation_status;
  new.moderation_reason := old.moderation_reason;
  new.moderated_at := old.moderated_at;
  new.moderated_by := old.moderated_by;
  return new;
end $function$;

drop trigger if exists listings_protect_moderation on public.listings;
create trigger listings_protect_moderation
  before update or delete on public.listings
  for each row
  execute function public.protect_listing_moderation();

-- Hidden while in review or removed --------------------------------------------

drop policy if exists "View active, own, bought, or discussed listings" on public.listings;
create policy "View active, own, bought, or discussed listings" on public.listings
  for select
  to authenticated
  using (
    (status = 'active' and moderation_status is null and public.is_user_active(seller_id))
    or seller_id = auth.uid()
    or buyer_id = auth.uid()
    or exists (select 1 from public.conversations c
               where c.listing_id = listings.id and c.buyer_id = auth.uid())
    or public.is_admin()
  );

drop policy if exists "Visitors can browse active listings" on public.listings;
create policy "Visitors can browse active listings" on public.listings
  for select
  to anon
  using (status = 'active' and moderation_status is null and public.is_user_active(seller_id));

-- No new conversations or trade offers on a hidden listing.
create or replace function public.block_moderated_listing()
  returns trigger
  language plpgsql
  security definer
  set search_path to ''
  as $function$
begin
  if exists (select 1 from public.listings
             where id = new.listing_id and moderation_status is not null) then
    raise exception 'This listing is no longer available.';
  end if;
  return new;
end $function$;

drop trigger if exists conversations_block_moderated on public.conversations;
create trigger conversations_block_moderated
  before insert on public.conversations
  for each row
  execute function public.block_moderated_listing();

drop trigger if exists trade_offers_block_moderated on public.trade_offers;
create trigger trade_offers_block_moderated
  before insert on public.trade_offers
  for each row
  execute function public.block_moderated_listing();

-- Notifications (for sellers) --------------------------------------------------

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  kind text not null,
  title text not null,
  body text not null,
  read_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  constraint notifications_kind_check
    check (kind in ('listing_taken_down', 'listing_removed', 'listing_restored'))
);

create index if not exists notifications_user_idx
  on public.notifications using btree (user_id, created_at desc);

alter table public.notifications enable row level security;

-- People read their own and mark them read. Only the functions below create them.
revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;

drop policy if exists "Users read their own notifications" on public.notifications;
create policy "Users read their own notifications" on public.notifications
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users mark their own notifications read" on public.notifications;
create policy "Users mark their own notifications read" on public.notifications
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Moderation log (admins only) -------------------------------------------------

create table if not exists public.listing_moderation_log (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings (id) on delete set null,
  seller_id uuid references public.users (id) on delete set null,
  listing_title text not null,
  action text not null,
  reason text,
  admin_id uuid references public.users (id) on delete set null,
  created_at timestamp with time zone not null default now(),
  constraint listing_moderation_log_action_check
    check (action in ('taken_down', 'removed', 'restored'))
);

create index if not exists listing_moderation_log_created_idx
  on public.listing_moderation_log using btree (created_at desc);
create index if not exists listing_moderation_log_listing_idx
  on public.listing_moderation_log using btree (listing_id);

alter table public.listing_moderation_log enable row level security;

revoke all on table public.listing_moderation_log from anon, authenticated;
grant select on table public.listing_moderation_log to authenticated;

drop policy if exists "Admins read the moderation log" on public.listing_moderation_log;
create policy "Admins read the moderation log" on public.listing_moderation_log
  for select
  to authenticated
  using (public.is_admin());

-- Admin actions -----------------------------------------------------------------

-- Shared by the three actions: set the listing's moderation state, log it,
-- and notify the seller.
create or replace function public.moderate_listing(
  p_listing uuid,
  p_action text,
  p_reason text
)
  returns void
  language plpgsql
  security definer
  set search_path to ''
  as $function$
declare
  l public.listings;
  reason text := nullif(btrim(p_reason), '');
  note_title text;
  note_body text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.';
  end if;

  select * into l from public.listings where id = p_listing;
  if not found then
    raise exception 'That listing doesn’t exist anymore.';
  end if;

  if p_action = 'taken_down' then
    if l.moderation_status = 'in_review' then
      raise exception 'This listing is already in review.';
    end if;
    update public.listings
    set moderation_status = 'in_review', moderation_reason = reason,
        moderated_at = now(), moderated_by = auth.uid()
    where id = p_listing;
    note_title := 'Your listing was taken down for review';
    note_body := '“' || l.title || '” is hidden from Browse while an admin reviews it.'
                 || coalesce(' Note from the admin: ' || reason, '')
                 || ' You’ll be told when it’s back up or if it’s removed.';

  elsif p_action = 'removed' then
    if reason is null then
      raise exception 'Add a reason before removing the listing. The seller will see it.';
    end if;
    if l.moderation_status = 'removed' then
      raise exception 'This listing is already removed.';
    end if;
    update public.listings
    set moderation_status = 'removed', moderation_reason = reason,
        moderated_at = now(), moderated_by = auth.uid()
    where id = p_listing;
    note_title := 'Your listing was removed';
    note_body := '“' || l.title || '” was removed by an admin. Reason: ' || reason
                 || ' If you think this is a mistake, you can appeal from the Contact page.';

  elsif p_action = 'restored' then
    if l.moderation_status is null then
      raise exception 'This listing isn’t taken down.';
    end if;
    update public.listings
    set moderation_status = null, moderation_reason = null,
        moderated_at = now(), moderated_by = auth.uid()
    where id = p_listing;
    note_title := 'Your listing is back up';
    note_body := '“' || l.title || '” was reviewed and is visible on Browse again.'
                 || coalesce(' Note from the admin: ' || reason, '');

  else
    raise exception 'Unknown action.';
  end if;

  insert into public.listing_moderation_log (listing_id, seller_id, listing_title, action, reason, admin_id)
  values (p_listing, l.seller_id, l.title, p_action, reason, auth.uid());

  insert into public.notifications (user_id, listing_id, kind, title, body)
  values (l.seller_id, p_listing, 'listing_' || p_action, note_title, left(note_body, 2000));
end $function$;

revoke all on function public.moderate_listing(uuid, text, text) from public, anon, authenticated;

create or replace function public.admin_take_down_listing(p_listing uuid, p_reason text default null)
  returns void
  language plpgsql
  security definer
  set search_path to ''
  as $function$
begin
  perform public.moderate_listing(p_listing, 'taken_down', p_reason);
end $function$;

create or replace function public.admin_restore_listing(p_listing uuid, p_note text default null)
  returns void
  language plpgsql
  security definer
  set search_path to ''
  as $function$
begin
  perform public.moderate_listing(p_listing, 'restored', p_note);
end $function$;

-- Replaces the old version, which deleted the listing. Now it's hidden and
-- kept, with a required reason, and its open reports are closed.
-- Returns how many reports it closed.
create or replace function public.admin_remove_listing(p_listing uuid, p_note text default null)
  returns integer
  language plpgsql
  security definer
  set search_path to ''
  as $function$
declare
  closed integer := 0;
begin
  perform public.moderate_listing(p_listing, 'removed', p_note);

  update public.reports
  set status = 'listing_removed', admin_note = coalesce(nullif(btrim(p_note), ''), admin_note)
  where status = 'open' and target_type = 'listing' and target_id = p_listing;
  get diagnostics closed = row_count;

  return closed;
end $function$;

revoke all on function public.admin_take_down_listing(uuid, text) from public, anon;
grant execute on function public.admin_take_down_listing(uuid, text) to authenticated;
revoke all on function public.admin_restore_listing(uuid, text) from public, anon;
grant execute on function public.admin_restore_listing(uuid, text) to authenticated;
revoke all on function public.admin_remove_listing(uuid, text) from public, anon;
grant execute on function public.admin_remove_listing(uuid, text) to authenticated;
