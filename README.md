<p align="center">
  <img src="public/logo.svg" alt="Husky Exchange logo" width="120">
</p>

# Husky Exchange

A campus-only marketplace where verified Northeastern students and alumni buy, sell and trade
with each other: textbooks, dorm furniture, electronics, mini fridges, clothes and tickets.

- **Northeastern only.** Accounts need an `@northeastern.edu` email and a verified address.
- **In person.** Buyers and sellers meet at a general campus spot (Snell Library, Curry Student
  Center, ISEC, …), or transfer tickets online. The site never asks for a home address.
- **No payments on the site.** Sellers choose how they get paid (cash, Venmo, Zelle, Cash App,
  PayPal, Apple Cash) or mark a listing open to trades.

Built by Oasis group 2 (Fall 2026). Student project, not an official Northeastern University service.

---

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Running it locally](#running-it-locally)
- [Database and migrations](#database-and-migrations)
- [Project structure](#project-structure)
- [Deployment](#deployment)
- [Team workflow](#team-workflow)

## Features

**Accounts**
- Sign up with an `@northeastern.edu` email only (checked in the database, not just the form).
- Email verification with a "Resend link" option; unverified accounts can't post or message.
- Log in, log out, and reset a forgotten password by email.
- Profile with display name, photo, grad year, student/alum, and a short bio; account deletion.

**Listings**
- Post a listing with 1–8 photos, title, description, price (or free, or trade only), category,
  condition, tags, payment methods and a pickup spot.
- Photos are resized and compressed in the browser before upload, which also strips GPS data;
  the storage bucket enforces 5 MB, images only.
- Category fields: course code for textbooks, size for clothing, event date for tickets
  (tickets have no condition).
- Sellers edit their listings and move them between Active, Pending and Sold.
- Up to 10 new listings a day per member (admins are exempt).

**Browsing**
- Home feed of listing cards, 24 at a time with "Load more".
- Keyword search across titles, tags, categories and sellers, with typo tolerance.
- Combinable filters (category, price, condition, payment, pickup spot), tag filters and sorting.
- Logged-out visitors can browse cards; full details need an account.
- Listing pages with a photo gallery, details, a shareable link, and a map of the pickup spot.
- Save listings with the heart on a card or listing page, and find them later on the Saved page.
- First-time visitors see a 16-second intro flyover on the landing page (skippable).

**Messaging and trades**
- "Message seller" opens one conversation per buyer per listing.
- Inbox with unread dots, plus an unread dot in the nav; new messages appear within seconds.
- Trade offers inside the conversation (cash, an item, or both) that the seller accepts or declines.
- Message sending is rate-limited in the database.

**Trust and safety**
- Mark a listing sold to a buyer; buyer and seller then rate each other.
- Public profiles with ratings, reviews and active listings.
- Report a listing, message or user.
- Block someone from a conversation or their profile; neither side can message or send trade
  offers until it's lifted (unblock from Profile).
- Admin dashboard to review reports, remove listings, and suspend or restore accounts.
- Seller dashboard with every listing, its status, and sales totals.

**Pages:** About, Help (how it works, safety tips, prohibited items), Terms and Contact.

## Tech stack

| Area | Tools |
| --- | --- |
| Frontend | [React 19](https://react.dev), [React Router 8](https://reactrouter.com), [Vite 8](https://vite.dev) |
| Styling | Plain CSS per page, plus [Tailwind CSS 4](https://tailwindcss.com) and shadcn/ui-style components ([Radix](https://www.radix-ui.com), [lucide](https://lucide.dev) icons, [sonner](https://sonner.emilkowal.ski) toasts) |
| Backend | [Supabase](https://supabase.com): Postgres with row-level security, Auth, Storage. There is no separate API server; the app talks to Supabase directly and the database enforces the rules. |
| Hosting | [Vercel](https://vercel.com) |
| Quality | [oxlint](https://oxc.rs) for linting, [Vitest](https://vitest.dev) unit tests, [Playwright](https://playwright.dev) end-to-end tests |

## Running it locally

### Prerequisites

- [Node.js](https://nodejs.org) 20.19 or newer (22 LTS recommended)
- Access to the team's Supabase project (for its URL and publishable key)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), only if you want a local
  database

### Setup

```bash
git clone git@github.com:Oasis-NEU/f26-group-2.git
cd f26-group-2
npm install
```

Create a file named `.env` in the project root:

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
# Optional: an official Google Maps Embed API key for the pickup-spot maps.
# Without it, the maps use Google's keyless embed.
VITE_GOOGLE_MAPS_EMBED_KEY=
```

Both Supabase values are in the Supabase dashboard under **Project Settings → API**. Use the
publishable (anon) key only. Every `VITE_` variable ends up in the browser, so never put the
`service_role` key here. `.env` is gitignored.

Then start the dev server:

```bash
npm run dev
```

and open http://localhost:5173. Vite only reads `.env` when it starts, so restart it after
changing the file.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Lint `src/` with oxlint |

### Working against a local database (optional)

To experiment without touching the shared project, run Supabase locally with Docker:

```bash
npx supabase start          # first run downloads the images
npx supabase status -o env  # local URL and keys
```

This applies every migration in `supabase/migrations/` and loads `supabase/seed.sql`, which adds
sample listings and three test accounts (password `password123` for all):
`maya.test@northeastern.edu`, `jordan.test@northeastern.edu` and `priya.test@northeastern.edu`.
Point a `.env.local` file at the local URL and publishable key from `supabase status` to use it,
and run `npx supabase stop` when you're done.

## Database and migrations

The schema lives in `supabase/migrations/` as timestamped SQL files. Every table has row-level
security, so the database itself decides who can read and change what.

**Making a schema change**

1. Add a new migration file (never edit one that has already been applied):
   ```bash
   npx supabase migration new short_description
   ```
2. Write the SQL, and make it safe to run more than once (`create or replace`, `if not exists`,
   `drop ... if exists`).
3. Test it on a local database (`npx supabase db reset` rebuilds it from all migrations).
4. Commit it with the code that needs it.

**Applying migrations to the shared project**

From the project root (the CLI is linked to the team project):

```bash
npx supabase migration list   # what's applied (Remote) and what isn't
npx supabase db push          # apply the pending ones
```

Before pushing, check that `migration list` shows only your new migration as pending. If a
teammate's migration also shows up, ask them first: SQL that was run by hand in the dashboard
doesn't get recorded. The shared database also serves the live site, so push a migration only
when the code that matches it is merged.

**Making someone an admin** (Supabase dashboard → SQL Editor):

```sql
update public.users set role = 'admin' where email = 'someone@northeastern.edu';
```

Admins see an **Admin** link in the nav and can open `/admin`.

## Project structure

```
├── public/              Static files: logo, favicon, intro video
├── src/
│   ├── auth/            Session context, route guards, resend-verification
│   ├── components/      Shared UI: nav, listing card, trade offers, reports, intro video, …
│   │   └── ui/          shadcn/ui-style primitives (button, dialog, sheet, …)
│   ├── data/            Everything that talks to Supabase (listings, messages, reviews, admin, …)
│   ├── hooks/           Unread messages, current account, media queries, …
│   ├── pages/           One file (plus CSS) per route: Landing, HomeFeed, Sell, ListingDetail, …
│   ├── types/           Shared TypeScript types (e.g. NewListing)
│   ├── utils/           Small helpers (photo resizing, initials, intro video)
│   ├── App.jsx          Routes
│   └── index.css        Design tokens (colours, radii) and global styles
├── supabase/
│   ├── migrations/      Database schema, policies and functions
│   ├── seed.sql         Sample data for local development
│   └── config.toml      Local Supabase settings
├── tests/
│   ├── e2e/             Playwright end-to-end tests
│   └── unit/            Vitest unit tests
└── .claude/             Claude Code project skill and agents (see .claude/agents/README.md)
```

The design rules (dark theme, colours, type, accessibility, copy voice) are written down in
`.claude/skills/nu-exchange/SKILL.md`, and a live reference of the UI components is at
`/design-system` when the app is running.

## Deployment

The site is hosted on Vercel and deploys from `main`. `vercel.json` rewrites every path to
`index.html` so client-side routes like `/listings/<id>` work on refresh.

## Team workflow

- Work tracking lives in Jira, project **KAN**. Put the ticket key in branch names or commit
  messages (e.g. `KAN-57: ...`).
- One branch per ticket, merged into `main` through a pull request.
- Run `npm run lint` before opening a pull request.
- Database changes go in a migration in the same pull request as the code that needs them.
