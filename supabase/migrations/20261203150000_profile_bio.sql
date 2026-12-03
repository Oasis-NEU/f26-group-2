-- A short "About you" on profiles, shown on public profile pages (/users/:id).
-- Members can read it; each user can change only their own (the existing
-- "Users can update their own profile" policy). Safe to run more than once.

alter table public.users add column if not exists bio text;

alter table public.users drop constraint if exists users_bio_check;
alter table public.users
  add constraint users_bio_check check (char_length(bio) <= 300);

-- users has column-level grants: authenticated only sees and edits the
-- columns listed, so the new one has to be added (email stays hidden).
grant select (bio), update (bio) on public.users to authenticated;
