# Space Whale Portal: agent handover

Read this first. It covers what the portal is, where things live, how to deploy, the gotchas that cost real time, and what is still open.

## Stack and where things live

- **App:** Next.js 15 (App Router) with React and Tailwind, in this folder (`space-whale-hub`).
- **Git:** remote `origin` is `https://github.com/Liturgy11/space-whale-hub.git`, branch `main`. Work is committed and pushed directly to `main`.
- **Git root gotcha:** the git repository root is `/Users/lizmccarthy`, not this folder. Run git from there, and prefix paths with `space-whale-hub/`. For example: `git -C /Users/lizmccarthy add space-whale-hub/src/...`. Running `git` inside this folder fails with "no .git".
- **Hosting:** Vercel project `space-whale-portal` (team `liturgy11s-projects`) builds from `main`. The project called `space-whale-hub` on Vercel is old and unused.
- **Database and storage:** Supabase project `qrmdgbzmdtvqcuzfkwar`.
- **Environment variables:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (in `.env.local` locally and in Vercel). Optional: `ADMIN_EMAIL`. Never write values into the repo.

## Deploying

- Pushing to `main` triggers a Vercel build.
- The CLI is installed at `/usr/local/bin/vercel`. Use `vercel ls space-whale-portal --yes` to check status.
- Redeploy an existing deployment with `vercel redeploy <url> --target production`.
- A failed build last time was a transient Google font fetch in `src/app/layout.tsx`. A redeploy of the same commit fixed it. Check the logs with `vercel inspect <url> --logs` before changing code.
- TypeScript reports about 38 errors across unrelated files, including two in `src/app/api/get-posts-secure/route.ts` in legacy code. The Vercel build still passes, so they have not been fixed. Don't assume a new type error is yours without checking.

## Database setup

SQL files live in the repo root. They were run in the Supabase SQL Editor by hand. There is no migration runner. The ones that matter most now:

- `supabase-restore-posts-archive-public-read.sql`: public read for `posts` and `archive` images. Run.
- `supabase-gallery-pieces.sql`: the `gallery_pieces` table and public `gallery` bucket. Run.
- `supabase-fix-avatars-listing.sql` and `supabase-fix-storage-listing.sql`: storage listing policy. Confirm they have been run.
- `supabase-revoke-public-definer-execute.sql`: revokes public execute on definer functions. Confirm.

Journal storage is private. Journal media is only served through signed URLs.

## Feature map

- **Constellation** (`src/components/constellation/ConstellationTabs.tsx`): three tabs, in the order Gallery, Archive, Mycelial Network. Gallery is the default. Use `?tab=archive` or `?tab=network` to override.
- **Gallery** (`src/components/gallery/`):
  - `GalleryPage.tsx`: image-first two-column grid, detail view with swipe and arrow keys, admin add, edit and remove controls. Rendered via portal to `document.body`.
  - `GalleryUploadModal.tsx`: add and edit form. Uploads go directly to storage through a signed upload URL. The consent checkbox is required for new pieces.
  - Public read: `src/app/api/get-gallery-pieces/route.ts`. Credit lines are computed server-side, so an anonymous artist's name never reaches the browser.
  - Admin writes: `src/app/api/gallery/` (`sign-upload`, `create-piece`, `get-piece`, `update-piece`, `delete-piece`). All use `verifyAdminUser`.
  - Shared types: `src/lib/gallery-pieces.ts` and `src/lib/gallery-attribution.ts`.
- **Orbit (community feed):** `src/components/feed/`. Journal media shared to Orbit is signed on read in `src/app/api/get-posts-secure/route.ts`. Shares from Inner Space copy the image into the public `posts` bucket.
- **Inner Space (journal):** `src/components/journal/JournalList.tsx`. Journal bucket is private.
- **Archive:** `src/components/archive/`, with albums.

## Gotchas

- **Next.js route files** can only export route handlers (`GET`, `POST`) and config. Put any shared helper in `src/lib/`. Otherwise the build fails.
- **Cache on the gallery list:** the public API sets `s-maxage=60`. After an admin change, the client calls `loadPieces(true)` to bypass the CDN. Keep that pattern for any new admin change that should show immediately.
- **Overlays:** full-screen modals are portalled to `document.body` with `createPortal`. Otherwise the top header and mobile bottom nav cover them.
- **Admin email** is hard-coded in about ten files, including `GalleryPage`, `gallery-pieces.ts`, `auth-server.ts` (env override), `SiteNav.tsx`, `AuthContext.tsx`, the admin pages and `ArchiveUpload.tsx`. Changing the admin account means updating all of them. Server-side checks always use `verifyAdminUser` and are what actually protect the writes.
- **Security advisor warnings:** the Free-plan HIBP warning is accepted for now. The "listing" warnings on `posts` and `archive` are accepted because those are public community images.

## Current state (as of 3 Dec 2026)

- Everything is pushed. The latest commit is `fff1350b`, "Let admins edit gallery piece details."
- The gallery has one live piece, *Unhinged underwater* by Lit, added with consent ticked. Confirm this is intended.
- Gallery features done: add, edit, remove, swipe, two-column grid, gallery as default tab, custom tab icon (`pink-stack.png`).
- The Orbit image fix is deployed. The flannel flower post displays correctly.

## Open items

- More gallery pieces. The user has some artists in mind to ask. Consent request messages and a short permissions note have not been drafted yet; offer to draft them.
- Possible calmer gallery backdrop (a solid panel behind the grid). Not done, and the user said the current look was fine.
- Dedicated gallery icon. Currently `pink-stack.png`.
- About page drafts: the user owns and edits these.
- Self-hosting the Google font to remove the build flake.
- Resources page: the user wants only a few links before launch. Not revisited recently.
- Edit currently changes details only. Changing an image means removing the piece and re-adding it.

## Working style

- The user is not a developer. Explain changes in plain language, and verify before claiming something works.
- Keep UI changes small and show the user what changed.
- Commit and push when the user asks, with a clear message. Only stage files for the task. Do not stage the untracked clutter in the repo (`scripts/`, `.cursor/`, photo report files, and the home-folder dotfiles).
