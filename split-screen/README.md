# Split Screen

Group-decision app: everyone answers 3 quick preference prompts, an AI negotiates
against real venue data, and proposes 3 options the group votes on until one wins.
MVP scope: food decisions only (movie/trip are stubbed and disabled in the UI).

## Stack

- Frontend: React + Vite, deployed on Vercel
- Backend: Vercel serverless functions (`/api`)
- DB: Supabase (Postgres + Realtime)
- APIs: Anthropic (negotiation), Google Places API (New) (venue search + autocomplete)
- No auth — identity is a name typed on join; decisions are reached via an unguessable link (`/d/{token}`)

## 1. Get the three API keys

**Anthropic** — console.anthropic.com → Settings → API Keys → Create Key.

**Google Places API (New)** — console.cloud.google.com → create/select a project →
APIs & Services → Library → enable **"Places API (New)"** → APIs & Services →
Credentials → Create Credentials → API key. For production, restrict the key
by HTTP referrer/IP; this app only ever calls Places from serverless
functions, so an IP/API restriction (not referrer) is appropriate.

**Supabase** — supabase.com → New project (free tier). Once it's provisioned:
- Project Settings → API → copy `Project URL`, the `anon` `public` key, and the
  `service_role` `secret` key.
- SQL Editor → New query → paste the contents of `supabase/schema.sql` → Run.
  This creates the `decisions`/`participants` tables, RLS policies, and
  enables Realtime on both tables.

## 2. Configure environment variables

Copy `.env.example` to `.env` for local dev, or set the same names in Vercel's
Project Settings → Environment Variables for deployment:

```
ANTHROPIC_API_KEY=...
ANTHROPIC_MODEL=claude-sonnet-5      # override to pin a different model
GOOGLE_PLACES_API_KEY=...
SUPABASE_URL=...
SUPABASE_SERVICE_KEY=...             # service_role key — server-side only, never expose to the client

VITE_SUPABASE_URL=...                # same as SUPABASE_URL
VITE_SUPABASE_ANON_KEY=...           # anon/public key — safe for the browser (RLS restricts it to SELECT)
```

## 3. Run locally

```bash
npm install
npm i -g vercel   # if you don't already have it
vercel dev        # serves the Vite frontend AND /api functions together on one port
```

`npm run dev` alone only serves the frontend — the `/api` routes need Vercel's
dev server (or a deploy) to run, since they're Node serverless functions.

## 4. Deploy

```bash
vercel            # first deploy, links the project
vercel --prod
```

Set the environment variables above in the Vercel dashboard before deploying,
or `vercel env add <NAME>` from the CLI.

## How it works

1. **Create** (`/`) — host picks a category (food, for MVP), types a
   location (autocompleted via a serverless proxy to Places so the API key
   never reaches the browser), sets a deadline (15/30/60 min), and gets a
   share link `/d/{token}`.
2. **Join** — each person opens the link, types their name, budget, mood, and
   constraints (~15 seconds).
3. **Negotiate** — the host taps "Negotiate now" (or it fires automatically
   once the deadline passes, checked lazily on every state read). The
   backend pulls 15–20 open, real venues from Google Places Text Search,
   widening the search once if fewer than 3 usable candidates come back,
   then sends the shortlist + everyone's preferences to Claude, which
   returns the top 3 with a reason naming who each option satisfies and an
   honest tradeoff.
4. **Vote** — everyone taps an option; votes update live for the whole group
   via Supabase Realtime (polling every 5s as a fallback). A majority
   (`floor(n/2)+1`) locks the winner with a Google Maps link. An all-voted
   tie surfaces a "split vote" state with a re-negotiate option (excludes
   the previously proposed places). If the deadline passes with votes still
   missing, the majority is computed over votes actually cast.

## Guardrails baked in

- Negotiate is capped at 3 runs per decision (Places + Anthropic cost control).
- Free text (mood/constraints/notes) is sanitized before being interpolated
  into the LLM prompt, and used strictly as data, not instructions.
- Max 8 participants per decision.
- Both external API keys are used server-side only, in `/api` functions —
  never shipped to the client. The Supabase anon key shipped to the browser
  can only `SELECT` (see RLS policies in `supabase/schema.sql`); all writes
  go through the API routes using the service-role key.

## Out of scope for this MVP

Accounts/history/push notifications, movie/trip categories (UI stubbed and
disabled), payments/affiliate links, native apps (mobile web only, designed
mobile-first).
