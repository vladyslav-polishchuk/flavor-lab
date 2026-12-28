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
  saved recipes or free-text dishes, drag & drop to move (Alt to copy), and
  turn the plan into a shopping list. The menu is one two-week cycle that
  repeats forever: plan it once and every following fortnight shows the same
  dishes, with nothing to copy forward.
  A dish is either cooked in its meal (🔥) or leftovers of a batch cooked a
  few days earlier (♨️): leftovers need no shopping and cost nothing, so
  Sunday's chili eaten again on Monday and Tuesday is bought and priced once.
  Each meal is for a number of people (household defaults per meal, weekdays
  vs. the weekend, e.g. lunch alone on weekdays), so the plan shows how many
  portions of a batch are left and suggests where to eat them. Each dish
  shows its estimated price, and leftovers show how long they take to warm
  up (set per recipe: 2 min in the microwave or 20 in the oven)
- Shopping list generator: pick recipes -> aggregate ingredients -> subtract
  what's already in your pantry -> get a clean checklist. Amounts are rounded
  up to whole packs (15 ml of oil -> one 500 ml bottle), and what the pantry
  already covers is listed greyed out as "already at home", with a "running
  low" hint when little would be left. Items are grouped by store section
  (vegetables & fruits, meat & fish, dairy & eggs, grains & pasta, oils, sauces
  & spices, snacks & sweets, household & personal care, frozen, other) and
  sorted A–Z within each, so things that sit together in the shop are listed
  together
- English, Ukrainian, Russian and Polish. Ingredient names can be translated
  too: each person sees them in their own language once a translation is added
  on the Stock page

## Tech stack

- **Nuxt 4** (Vue 3) as a client-rendered SPA (`ssr: false`) with Nitro server
  routes used only for authenticated data access
- **Supabase** for Postgres, Auth and Storage (all on the free tier)
- **Tailwind CSS** for styling, **Zod** for input validation

## Architecture

```
Browser (Vue SPA)
   |  login / CRUD / upload
   v
Nitro server routes (/server/api/*)
   |
   v
Supabase (DB + Auth +
Storage, RLS per user)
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
   `recipe-images` storage bucket. To reset an existing database, run
   [`supabase/migrations/0000_cleanup.sql`](supabase/migrations/0000_cleanup.sql)
   first: it drops everything in the `public` schema (auth users and storage
   are kept).
3. Under **Authentication -> Providers**, enable **Google** for regular
   sign-in, and keep **Email** enabled for password sign-in. The app has no
   public sign-up form: email + password accounts are created by you (see
   [Test / demo accounts](#test--demo-accounts)).
4. (Optional) After signing in to the app once, run
   [`supabase/seed/seed.sql`](supabase/seed/seed.sql) in the SQL editor to load a few
   sample recipes, pantry items and a starter shopping list.

### 3. Configure environment variables

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

| Variable               | Where to find it                                    |
| ---------------------- | --------------------------------------------------- |
| `SUPABASE_URL`         | Supabase -> Project Settings -> API -> Project URL  |
| `SUPABASE_KEY`         | Supabase -> Project Settings -> API -> anon key     |
| `SUPABASE_SERVICE_KEY` | Supabase -> Project Settings -> API -> service_role |

> `SUPABASE_SERVICE_KEY` is a **server-only secret**. It is never bundled into
> the client.

### 4. Run the dev server

```bash
npm run dev
```

Open http://localhost:3000.

## Code quality

- **Prettier** formats everything (`.prettierrc.json`: no semicolons, single
  quotes, 100 columns, Tailwind classes sorted automatically).
- **ESLint** (`eslint.config.mjs`) builds on `@nuxt/eslint`, which knows about
  Vue, TypeScript and Nuxt auto-imports. It checks code quality only; formatting
  is left to Prettier.
- **Translations** are linted too (`@intlify/eslint-plugin-vue-i18n`): every key
  used in code must exist, every locale must have the same keys, unused keys
  are errors, and words in templates must go through `t()` (icons and
  punctuation are fine). Keys built at runtime, like ``t(`units.${code}`)``,
  are listed under `ignores` in `no-unused-keys`: add new dynamic prefixes there.
- **Warning budget:** `npm run lint` fails if there are more than 84 warnings
  (81 `any`s from the untyped Supabase client and 3 files over 500 lines).
  When you fix some, lower the number in the `lint` script so it can only go
  down.
- A **pre-commit hook** (simple-git-hooks + lint-staged) lints and formats the
  staged files. It is installed by `npm install`.
- **CI** (`.github/workflows/ci.yml`) runs the format and lint checks on every
  push to `main` and on pull requests.

```bash
npm run check         # format check + lint, the same as CI
npm run lint:fix      # auto-fix lint problems
npm run format        # format all files
npm run typecheck     # vue-tsc; not in CI yet (see below)
```

`npm run typecheck` still reports errors because the Supabase client has no
generated `Database` types, so query results are typed as `never`. Generate
them with `supabase gen types typescript` into `app/types/database.types.ts` to
fix most of them, then add the typecheck to `check` and CI.

## Test / demo accounts

To give someone (a tester, or an AI agent like Claude / ChatGPT) easy access
without Google:

1. In Supabase go to **Authentication -> Users -> Add user -> Create new user**,
   enter an email + password and tick **Auto Confirm User** (no email is sent).
2. They can now sign in on `/login` with that email and password. A personal
   house is created for them automatically on first sign-in.
3. To let them see _your_ data, open **Household** in the app, create an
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
  utils/             Auth helpers, DB helpers, Zod schemas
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
