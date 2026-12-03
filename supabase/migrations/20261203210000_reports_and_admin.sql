-- Reports and the admin page.
--
-- Members report listings, people, and messages (the reports table and its
-- policies already exist: members file, reporters see their own, admins see
-- and resolve all). This adds:
--   * Checks on new reports: the thing exists, it isn't your own, "other"
--     needs details, one open report per thing per person, 10 an hour.
--   * Resolving stamps who and when; an admin note can explain the decision.
--   * admin_set_user_status(): suspend or restore an account, closing the
--     open reports about that person.
--   * admin_remove_listing(): delete a listing, closing its open reports.
--   * Suspended sellers' listings drop off Browse (they still see their own).
--   * Admins can delete listing photos from Storage, so removing a listing
--     doesn't leave its files behind.
--
-- Make someone an admin in the SQL editor:
--   update public.users set role = 'admin' where email = 'someone@northeastern.edu';
--
-- Safe to run more than once.

-- Reports: note column and indexes -----------------------------------------

alter table public.reports add column if not exists admin_note text;

alter table public.reports drop constraint if exists reports_admin_note_check;
alter table public.reports
  add constraint reports_admin_note_check check (char_length(admin_note) <= 1000);

-- One open report per person per thing (they can report again once it's closed).
create unique index if not exists reports_one_open_per_reporter
  on public.reports using btree (reporter_id, target_type, target_id)
  where status = 'open';

create index if not exists reports_status_idx
  on public.reports using btree (status, created_at desc);

create index if not exists reports_target_idx
  on public.reports using btree (target_type, target_id);

-- Report rules ---------------------------------------------------------------

create or replace function public.on_report_change()
  returns trigger
  language plpgsql
  security definer
  set search_path to ''
  as $function$
declare
  owner_id uuid;
begin
  if tg_op = 'INSERT' then
    new.status := 'open';
    new.resolved_by := null;
    new.resolved_at := null;
    new.admin_note := null;
    new.details := nullif(btrim(new.details), '');

    if new.reason = 'other' and new.details is null then
      raise exception 'Tell us what’s wrong so we can look into it.';
    end if;

    -- The thing must exist, and it can't be your own.
    if new.target_type = 'listing' then
      select seller_id into owner_id from public.listings where id = new.target_id;
      if not found then raise exception 'That listing doesn’t exist anymore.'; end if;
    elsif new.target_type = 'user' then
      select id into owner_id from public.users where id = new.target_id;
      if not found then raise exception 'That account doesn’t exist anymore.'; end if;
    elsif new.target_type = 'message' then
      select m.sender_id into owner_id
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where m.id = new.target_id
        and new.reporter_id in (c.buyer_id, c.seller_id);
      if not found then raise exception 'You can only report messages sent to you.'; end if;
    end if;
    if owner_id is not null and owner_id = new.reporter_id then
      raise exception 'You can’t report your own listing, account, or message.';
    end if;

    if (select count(*) from public.reports
        where reporter_id = new.reporter_id
          and created_at > now() - interval '1 hour') >= 10 then
      raise exception 'You’ve sent a lot of reports in the last hour. Try again later.';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    -- What was reported never changes; admins only set the outcome.
    new.reporter_id := old.reporter_id;
    new.target_type := old.target_type;
    new.target_id := old.target_id;
    new.reason := old.reason;
    new.details := old.details;
    new.created_at := old.created_at;
    new.admin_note := nullif(btrim(new.admin_note), '');

    if new.status is distinct from old.status then
      if new.status = 'open' then
        new.resolved_by := null;
        new.resolved_at := null;
      else
        new.resolved_by := auth.uid();
        new.resolved_at := now();
      end if;
    end if;
  end if;

  return new;
end $function$;

drop trigger if exists reports_on_change on public.reports;
create trigger reports_on_change
  before insert or update on public.reports
  for each row
  execute function public.on_report_change();

-- Suspended sellers' listings drop off Browse ---------------------------------

-- Can be called by anyone (visitors included) without exposing the users table.
create or replace function public.is_user_active(p_user uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path to ''
  as $function$
  select exists (select 1 from public.users where id = p_user and status = 'active');
$function$;

revoke all on function public.is_user_active(uuid) from public;
grant execute on function public.is_user_active(uuid) to anon, authenticated;

drop policy if exists "View active, own, bought, or discussed listings" on public.listings;
create policy "View active, own, bought, or discussed listings" on public.listings
  for select
  to authenticated
  using (
    (status = 'active' and public.is_user_active(seller_id))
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
  using (status = 'active' and public.is_user_active(seller_id));

-- Admin actions -----------------------------------------------------------------

-- Suspend ('suspended') or restore ('active') an account. Suspending closes
-- the open reports about that person, their listings, and their messages.
-- Returns how many reports it closed.
create or replace function public.admin_set_user_status(
  p_user uuid,
  p_status public.user_status,
  p_note text default null
)
  returns integer
  language plpgsql
  security definer
  set search_path to ''
  as $function$
declare
  target public.users;
  closed integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.';
  end if;
  if p_user = auth.uid() then
    raise exception 'You can’t change your own account status.';
  end if;

  select * into target from public.users where id = p_user;
  if not found then
    raise exception 'That account doesn’t exist anymore.';
  end if;
  if p_status = 'suspended' and target.role = 'admin' then
    raise exception 'Admins can’t be suspended here. Remove their admin role first.';
  end if;

  update public.users set status = p_status where id = p_user;

  if p_status = 'suspended' then
    update public.reports
    set status = 'user_suspended', admin_note = coalesce(nullif(btrim(p_note), ''), admin_note)
    where status = 'open'
      and ((target_type = 'user' and target_id = p_user)
        or (target_type = 'listing' and target_id in (select id from public.listings where seller_id = p_user))
        or (target_type = 'message' and target_id in (select id from public.messages where sender_id = p_user)));
    get diagnostics closed = row_count;
  end if;

  return closed;
end $function$;

-- Delete a listing and close its open reports. Remove its photos from
-- Storage first (admins may, see below). Returns how many reports it closed.
create or replace function public.admin_remove_listing(p_listing uuid, p_note text default null)
  returns integer
  language plpgsql
  security definer
  set search_path to ''
  as $function$
declare
  closed integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.';
  end if;
  if not exists (select 1 from public.listings where id = p_listing) then
    raise exception 'That listing doesn’t exist anymore.';
  end if;

  update public.reports
  set status = 'listing_removed', admin_note = coalesce(nullif(btrim(p_note), ''), admin_note)
  where status = 'open' and target_type = 'listing' and target_id = p_listing;
  get diagnostics closed = row_count;

  delete from public.listings where id = p_listing;
  return closed;
end $function$;

revoke all on function public.admin_set_user_status(uuid, public.user_status, text) from public, anon;
grant execute on function public.admin_set_user_status(uuid, public.user_status, text) to authenticated;
revoke all on function public.admin_remove_listing(uuid, text) from public, anon;
grant execute on function public.admin_remove_listing(uuid, text) to authenticated;

-- Admins can remove any listing's photos ---------------------------------------

drop policy if exists "Admins read listing photos" on storage.objects;
create policy "Admins read listing photos" on storage.objects
  for select
  to authenticated
  using (bucket_id = 'listing-images' and public.is_admin());

drop policy if exists "Admins delete listing photos" on storage.objects;
create policy "Admins delete listing photos" on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'listing-images' and public.is_admin());
