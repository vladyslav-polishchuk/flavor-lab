# 🧪 Flavor Lab

An educational Nuxt 4 (Vue) app to keep track of favorite recipes, generate
smart shopping lists, plan your meals and track your home pantry.

## Features

- Google sign-in, plus email + password for admin-created (e.g. test) accounts
- Houses: share your kitchen with others as owner or read-only viewer
- Recipes CRUD with ingredient lists
- Pantry / home stock tracking: mobile-friendly cards with quick +/-
  adjustments, search, filters (stock, section, shelf life, price, unit) and
  sorting; each ingredient carries a typical price, an estimated shelf life and
  its store section
- Two-week meal plan: breakfast / lunch / dinner for each day, filled with
  saved recipes or free-text dishes, drag & drop to move (Alt to copy), copy
  the previous two weeks forward, and turn the plan into a shopping list.
  A dish is either cooked in its meal (🔥) or leftovers of a batch cooked a
  few days earlier (♨️): leftovers need no shopping and cost nothing, so
  Sunday's chili eaten again on Monday and Tuesday is bought and priced once.
  Each meal is for a number of people (household defaults per meal, weekdays
  vs. the weekend, e.g. lunch alone on weekdays), so the plan shows how many
  portions of a batch are left and suggests where to eat them
- Shopping list generator: pick recipes -> aggregate ingredients -> subtract
  what's already in your pantry -> get a clean checklist. Amounts are rounded
  up to whole packs (15 ml of oil -> one 500 ml bottle), and what the pantry
  already covers is listed greyed out as "already at home", with a "running
  low" hint when little would be left. Items are grouped by store section
  (vegetables & fruits, meat & fish, dairy & eggs, grains & pasta, oils, sauces
  & spices, snacks & sweets, household & personal care, frozen, other) and
  sorted A–Z within each, so things that sit together in the shop are listed
  together
- AI recipe images generated with Gemini
- English, Ukrainian, Russian and Polish. Ingredient names are translated too:
  each person sees them in their own language, new names are translated
  automatically with Gemini, and every translation can be corrected on the
  Stock page

## Tech stack

- **Nuxt 4** (Vue 3) as a client-rendered SPA (`ssr: false`) with Nitro server
  routes used only for authenticated data access and the AI proxy
- **Supabase** for Postgres, Auth and Storage (all on the free tier)
- **Gemini** for recipe photos (image generation) and ingredient name
  translation, called server-side so the API key is never exposed to the
  browser
- **Tailwind CSS** for styling, **Zod** for input validation

## Architecture

```
Browser (Vue SPA)
   |  login / CRUD / upload
   v
Nitro server routes (/server/api/*)
   |                         \
   v                          v
Supabase (DB + Auth +     Gemini API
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
   This creates all tables, Row Level Security policies, and the
   `recipe-images` storage bucket.
3. Under **Authentication -> Providers**, enable **Google** for regular
   sign-in, and keep **Email** enabled for password sign-in. The app has no
   public sign-up form: email + password accounts are created by you (see
   [Test / demo accounts](#test--demo-accounts)).
4. (Optional) After signing in to the app once, run
   [`supabase/seed.sql`](supabase/seed.sql) in the SQL editor to load a few
   sample recipes, pantry items and a starter shopping list.

### 3. Get a Gemini API key

Create a free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
It is used to generate recipe images (default model `gemini-2.5-flash-image`)
and to translate ingredient names (default model `gemini-2.5-flash`). Without
a key the app still works: ingredient names show as typed until someone adds
their translations on the Stock page.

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
| `NUXT_GEMINI_IMAGE_MODEL` | (optional) defaults to `gemini-2.5-flash-image` |

> `SUPABASE_SERVICE_KEY` and `NUXT_GEMINI_API_KEY` are **server-only secrets**.
> They are never bundled into the client.

### 5. Run the dev server

```bash
npm run dev
```

Open http://localhost:3000.

## Test / demo accounts

To give someone (a tester, or an AI agent like Claude / ChatGPT) easy access
without Google:

1. In Supabase go to **Authentication -> Users -> Add user -> Create new user**,
   enter an email + password and tick **Auto Confirm User** (no email is sent).
2. They can now sign in on `/login` with that email and password. A personal
   house is created for them automatically on first sign-in.
3. To let them see *your* data, open **Household** in the app, create an
   invite link with role **Viewer** (read-only) or **Owner** (full access),
   and have them open it while signed in. They can switch between houses from
   the profile menu.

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
  pages/             Route pages (recipes, meal-plan, pantry, shopping-list, auth)
  components/        Reusable UI (RecipeForm)
  layouts/           App shell with navigation
server/
  api/               Nitro endpoints (recipes, ingredients, meal-plan, shopping-list, houses)
  utils/             Auth helpers, DB helpers, Zod schemas, Gemini client
supabase/
  migrations/        SQL schema + RLS policies
```

## Security notes

- All API routes require an authenticated user and rely on Supabase Row Level
  Security so users can only access their own data.
- All external input is validated with Zod before hitting the database.
- Recipe image uploads are validated (type + size) and stored under
  server-generated paths (`<uid>/<uuid>.<ext>`) — never using the user's
  original filename.
- Secrets live only in server runtime config / environment variables.
