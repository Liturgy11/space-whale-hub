-- Constellation → Gallery: pieces table + public image bucket.
-- Run in Supabase SQL Editor. Safe to re-run.
--
-- Writes happen only through server API routes (service role), so there are
-- deliberately NO insert/update/delete policies for anon or authenticated.
-- Images live in the public "gallery" bucket. Listing is not exposed: the
-- bucket has no SELECT policy for the Storage API; images are only reached via
-- their direct public URLs, which the API returns.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table if not exists public.gallery_pieces (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  image_url text not null,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  title text,
  description text,
  medium text,
  artist_name text,
  name_preference text not null default 'named'
    check (name_preference in ('named', 'initials', 'anonymous')),
  content_note text,
  consent_confirmed boolean not null default false,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.gallery_pieces enable row level security;

-- Anyone can read published pieces directly (the app also reads via API).
drop policy if exists "Anyone can read published gallery pieces" on public.gallery_pieces;
create policy "Anyone can read published gallery pieces"
  on public.gallery_pieces
  for select
  to anon, authenticated
  using (is_published = true);

-- ---------------------------------------------------------------------------
-- Storage bucket (public object URLs, no listing policy)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('gallery', 'gallery', true)
on conflict (id) do update set public = true;
