# 🧪 Flavor Lab

An educational Nuxt 4 (Vue) app to keep track of favorite recipes, generate
smart shopping lists, track your home pantry, and **auto-refill your pantry by
photographing a grocery receipt** (parsed by Gemini AI).

## Features

- Email magic-link auth (Supabase)
- Recipes CRUD with ingredient lists
- Pantry / home stock tracking with quick +/- adjustments
- Two-week meal plan: breakfast / lunch / dinner for each day, filled with
  saved recipes or free-text dishes, drag & drop to move (Alt to copy), copy
  the previous two weeks forward, and turn the plan into a shopping list
- Shopping list generator: pick recipes -> aggregate ingredients -> subtract
  what's already in your pantry -> get a clean checklist
- AI receipt scanning: upload a receipt photo, review the detected products,
  and confirm to increment your pantry stock

## Tech stack

- **Nuxt 4** (Vue 3) as a client-rendered SPA (`ssr: false`) with Nitro server
  routes used only for authenticated data access and the AI proxy
- **Supabase** for Postgres, Auth and Storage (all on the free tier)
- **Gemini Flash** (multimodal understanding) for receipt parsing, called
  server-side so the API key is never exposed to the browser
- **Tailwind CSS** for styling, **Zod** for input validation

## Architecture

```
Browser (Vue SPA)
   |  login / CRUD / upload
   v
Nitro server routes (/server/api/*)
   |                         \
   v                          v
Supabase (DB + Auth +     Gemini Flash API
Storage, RLS per user)    (key server-side only)
```

## Getting started

### 1. Install dependencies

```bash
npm install
```

### 2. Create a Supabase project

1. Create a free project at [supabase.com](https://supabase.com).
2. In the SQL editor, run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
   This creates all tables, Row Level Security policies, and a private
   `receipts` storage bucket.
3. Under **Authentication -> Providers -> Email**, make sure email sign-in is
   enabled (magic links work out of the box).
4. (Optional) After signing in to the app once, run
   [`supabase/seed.sql`](supabase/seed.sql) in the SQL editor to load a few
   sample recipes, pantry items and a starter shopping list.

### 3. Get a Gemini API key

Create a free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
The default model is `gemini-2.5-flash`, which accepts image input and is free
on the API free tier.

### 4. Configure environment variables

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

| Variable                | Where to find it                                  |
| ----------------------- | ------------------------------------------------- |
| `SUPABASE_URL`          | Supabase -> Project Settings -> API -> Project URL |
| `SUPABASE_KEY`          | Supabase -> Project Settings -> API -> anon key    |
| `SUPABASE_SERVICE_KEY`  | Supabase -> Project Settings -> API -> service_role |
| `NUXT_GEMINI_API_KEY`   | Google AI Studio                                  |
| `NUXT_GEMINI_MODEL`     | (optional) defaults to `gemini-2.5-flash`         |

> `SUPABASE_SERVICE_KEY` and `NUXT_GEMINI_API_KEY` are **server-only secrets**.
> They are never bundled into the client.

### 5. Run the dev server

```bash
npm run dev
```

Open http://localhost:3000.

## Deploying free to Vercel

1. Push this repo to GitHub.
2. Import it into [Vercel](https://vercel.com). It auto-detects Nuxt.
3. Add the same environment variables from `.env` in
   **Project Settings -> Environment Variables**.
4. In Supabase **Authentication -> URL Configuration**, add your Vercel URL to
   the allowed redirect URLs (e.g. `https://your-app.vercel.app/confirm`).
5. Deploy.

Nuxt/Nitro also deploys free on Netlify and Cloudflare Pages if you prefer.

## Project structure

```
app/                 Vue SPA (pages, components, layouts)
  pages/             Route pages (recipes, pantry, shopping-list, scan, auth)
  components/        Reusable UI (RecipeForm)
  layouts/           App shell with navigation
server/
  api/               Nitro endpoints (recipes, stock, shopping-list, receipts)
  utils/             Auth helpers, DB helpers, Zod schemas, Gemini client
supabase/
  migrations/        SQL schema + RLS policies
```

## Security notes

- All API routes require an authenticated user and rely on Supabase Row Level
  Security so users can only access their own data.
- All external input is validated with Zod before hitting the database.
- Receipt uploads are validated (type + size) and stored under
  server-generated paths (`<uid>/<uuid>.<ext>`) — never using the user's
  original filename.
- Secrets live only in server runtime config / environment variables.
