-- Flavor Lab schema
-- Run this in the Supabase SQL editor (or via the Supabase CLI) for your project,
-- after `0000_cleanup.sql` when resetting an existing database.
--
-- Data is scoped to a "house" (a shared kitchen), not to a single user. Users
-- belong to houses through `house_members` with a role:
--   * owner  – full access (create / edit / delete everything)
--   * viewer – read-only (can see recipes, pantry, etc. but cannot change them)
-- Owners can invite family/friends with a shareable link (see `house_invites`).
--
-- Every new auth user automatically gets their own personal house (via a
-- trigger), so the app always has an active house to work with.

-- ---------------------------------------------------------------------------
-- Houses, members and invites
-- ---------------------------------------------------------------------------

create table public.houses (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'My Kitchen',
  currency    text not null default 'PLN',
  -- How many people usually eat each meal, on weekdays (Mon–Fri) and at the
  -- weekend: new meal-plan entries take their `portions` from here, and an
  -- empty slot's estimated cost scales with it. A recipe planned in the Snack
  -- & treat slot (e.g. a cake) follows the dinner count.
  meal_portions jsonb not null default
    '{"weekday": {"breakfast": 2, "lunch": 2, "dinner": 2}, "weekend": {"breakfast": 2, "lunch": 2, "dinner": 2}}',
  created_by  uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.house_members (
  house_id    uuid not null references public.houses (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  -- Denormalized email so members can be listed without querying auth.users
  -- (which is not readable through the anon/authenticated API).
  email       text,
  role        text not null check (role in ('owner', 'viewer')),
  created_at  timestamptz not null default now(),
  primary key (house_id, user_id)
);

-- Reusable invite links. A link stays valid until it expires or is revoked
-- (deleted), so an owner can share one link with several family members.
create table public.house_invites (
  id          uuid primary key default gen_random_uuid(),
  house_id    uuid not null references public.houses (id) on delete cascade,
  role        text not null check (role in ('owner', 'viewer')),
  token       text not null unique,
  created_by  uuid not null references auth.users (id) on delete cascade,
  expires_at  timestamptz not null default (now() + interval '7 days'),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Domain tables (scoped to a house)
-- ---------------------------------------------------------------------------

-- Canonical measurement units. Mirrors the app-side list in
-- `server/utils/units.ts`. `factor` expresses each unit on a single merged
-- scale (g/ml treated 1:1); `pieces` lives in its own `count` dimension and
-- only converts to itself. Domain tables reference these codes so free-text
-- unit typos are rejected at the database level.
create table public.units (
  code       text primary key,
  dimension  text not null check (dimension in ('measure', 'count')),
  factor     numeric not null
);

insert into public.units (code, dimension, factor) values
  ('g',      'measure', 1),
  ('ml',     'measure', 1),
  ('kg',     'measure', 1000),
  ('l',      'measure', 1000),
  ('tsp',    'measure', 5),
  ('tbsp',   'measure', 15),
  ('pieces', 'count',   1);

-- `video_url`: optional link to a video of the recipe (usually YouTube, which
-- the recipe page embeds; other links show as a plain link).
-- `reheat_time_minutes`: how long the dish takes to warm up when eaten as
-- leftovers (2 min in the microwave, 20 in the oven), shown on leftover meals
-- in the meal plan.
create table public.recipes (
  id            uuid primary key default gen_random_uuid(),
  house_id      uuid not null references public.houses (id) on delete cascade,
  title         text not null,
  description   text,
  instructions  text,
  servings      integer,
  cooking_time_minutes integer,
  reheat_time_minutes  integer check (reheat_time_minutes is null or reheat_time_minutes > 0),
  image_paths   text[] not null default '{}',
  video_url     text check (video_url is null or video_url ~ '^https?://'),
  created_at    timestamptz not null default now()
);

-- Ingredient names in the app's languages, e.g. {"en": "Eggs", "uk": "Яйця"}.
-- Keys are the app's locales: keep the list below in sync with
-- `shared/utils/locales.ts`.
create function public.valid_name_translations(t jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(t) = 'object' and not exists (
    select 1 from jsonb_each(t) as e (key, value)
    where e.key not in ('en', 'uk', 'ru', 'pl')
       or jsonb_typeof(e.value) <> 'string'
       or char_length(btrim(e.value #>> '{}')) not between 1 and 200
  );
$$;

-- Canonical, house-scoped ingredient catalog and single source of truth for
-- each ingredient a house uses. Every ingredient referenced anywhere (recipes,
-- pantry, price list, shopping list) is one row here, so "Eggs"/"eggs" resolve
-- to a single entity. Pantry stock and the typical price live directly on this
-- row: a newly referenced ingredient starts at `stock_quantity = 0` with no
-- price, and appears on the Stock page immediately.
--
-- `stock_quantity`/`stock_unit` = how much is on hand. `price` (nullable, unset
-- = not priced yet) is for a reference `price_quantity` + `price_unit`, e.g. 40
-- per 1000 g; estimated dish cost scales that to a recipe's ingredient quantity.
--
-- `pack_quantity`/`pack_unit` (nullable, unset = sold loose in any amount) is
-- how the product is sold, e.g. a 500 ml bottle or a 1 kg bag. The shopping
-- list buys whole packs: 15 ml of oil for a recipe puts one 500 ml bottle on
-- the list, and checking it off adds the whole bottle to stock. It is often
-- the same as the price reference amount, but needn't be (potatoes priced per
-- kg, sold loose).
--
-- `shelf_life_days` (nullable, unset = keeps indefinitely / not specified) is
-- roughly how long the product stays fresh once bought, e.g. 7 for milk. It is
-- the basis for expiring pantry stock later on.
--
-- Snack & Treat facets: `snack_kind` ('snack' = everyday snack such as nuts or
-- an apple, 'treat' = the occasional allowed treat such as ice cream; null =
-- neither) makes the ingredient a one-click choice in the meal plan's Snack &
-- Treat slot. `serving_quantity` + `serving_unit` is how much one planned
-- snack is (e.g. 30 g of nuts, 1 apple) and `icon` an optional emoji shown on
-- the calendar.
--
-- `category` is the store section the ingredient is found in, so the shopping
-- list can group what sits together in the shop: 'produce' (vegetables &
-- fruits), 'meat' (meat & fish), 'dairy' (milk, yogurt, skyr, cottage cheese,
-- eggs…), 'grains' (groats, rice, pasta, flour), 'cooking' (oils, sauces,
-- spices, canned goods), 'snacks' (snacks & sweets), 'household' (household &
-- personal care) and 'frozen'; null = other / not set.
--
-- `translations` is the name in the app's languages; `name` stays the name as
-- first typed, and a language missing from `translations` shows it. All of
-- them can be edited on the Stock page.
create table public.ingredients (
  id             uuid primary key default gen_random_uuid(),
  house_id       uuid not null references public.houses (id) on delete cascade,
  name           text not null,
  translations   jsonb not null default '{}'::jsonb
                   check (public.valid_name_translations(translations)),
  category       text check (category in ('produce', 'meat', 'dairy', 'grains', 'cooking', 'snacks', 'household', 'frozen')),
  stock_quantity numeric not null default 0,
  stock_unit     text references public.units (code),
  price          numeric,
  price_quantity numeric not null default 1,
  price_unit     text references public.units (code),
  pack_quantity  numeric check (pack_quantity is null or pack_quantity > 0),
  pack_unit      text references public.units (code),
  shelf_life_days integer check (shelf_life_days is null or shelf_life_days between 1 and 3650),
  snack_kind     text check (snack_kind in ('snack', 'treat')),
  serving_quantity numeric check (serving_quantity is null or serving_quantity > 0),
  serving_unit   text references public.units (code),
  icon           text check (icon is null or char_length(btrim(icon)) between 1 and 8),
  created_at     timestamptz not null default now()
);

-- Recipe line items: which catalog ingredient, how much, in what unit.
create table public.recipe_ingredients (
  id            uuid primary key default gen_random_uuid(),
  recipe_id     uuid not null references public.recipes (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  quantity      numeric,
  unit          text references public.units (code)
);

create table public.shopping_list_items (
  id            uuid primary key default gen_random_uuid(),
  house_id      uuid not null references public.houses (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  -- What to buy (one 500 ml bottle); null on `covered` items.
  quantity      numeric,
  unit          text references public.units (code),
  -- What the recipes use (15 ml of oil); null = unmeasured or a manual item.
  need_quantity numeric,
  need_unit     text references public.units (code),
  -- Pantry stock already covered the need when the list was made, so nothing
  -- needs buying: listed greyed out as "already at home" until moved to the
  -- items to buy.
  covered       boolean not null default false,
  checked       boolean not null default false,
  -- Where the item came from: 'recipe' rows are (re)generated from selected
  -- recipes and replaced on every generate; 'manual' rows are user-added and
  -- preserved across regeneration.
  source        text not null default 'recipe' check (source in ('recipe', 'manual')),
  -- Recipes a generated item is needed for (one item can merge an ingredient
  -- from several recipes). Empty for manual items and planned single products.
  recipe_ids    uuid[] not null default '{}',
  -- Meal-plan weeks (their Mondays) whose planned snacks & treats this item
  -- buys for. Lets the list say "for: snacks & treats, 28 Dec – 3 Jan" and the
  -- snack picker flag what's already on the list for a week. Empty otherwise.
  snack_weeks   date[] not null default '{}',
  -- Amount (in this item's `unit`) already added to pantry stock when the item
  -- was checked off (bought). NULL means nothing has been applied yet; it is
  -- reversed when the item is unchecked. Keeps check/uncheck idempotent.
  stock_applied numeric,
  created_at    timestamptz not null default now()
);

-- Records each time a recipe is cooked so we can show per-recipe counters
-- ("cooked this month" and "cooked in total"). Marking a recipe as cooked also
-- decrements pantry stock (handled in the API), but the historical count lives
-- here so it survives stock changes.
create table public.cook_logs (
  id          uuid primary key default gen_random_uuid(),
  house_id    uuid not null references public.houses (id) on delete cascade,
  recipe_id   uuid not null references public.recipes (id) on delete cascade,
  cooked_at   timestamptz not null default now(),
  created_by  uuid references auth.users (id),
  created_at  timestamptz not null default now()
);

-- Meal plan: one two-week menu per house that repeats forever. Each entry puts
-- one dish into one meal slot (breakfast / lunch / dinner / snack) of one day
-- of the cycle. A slot can hold several entries (e.g. soup + main course),
-- ordered by `position`.
--
-- `date` is the cycle day, stored as a day of the reference fortnight
-- 2024-01-01 (a Monday) – 2024-01-14; the app shows it on every real day a
-- whole number of fortnights away (see `shared/utils/mealCycle.ts`), so
-- weekdays line up and week 1 always runs Monday → Sunday.
--
-- An entry is exactly one of:
--  * a saved recipe (`recipe_id`), or
--  * a single product (`ingredient_id` + `quantity`/`unit`, e.g. 30 g of nuts
--    or 1 ice cream).
-- There is no free text: everything planned is a recipe or an ingredient, so
-- every entry is priced from ingredient prices and feeds the shopping list.
--
-- The `snack` slot is the day's "Snack & Treat": usually product entries for
-- the day's snack (nuts, fruit, yogurt…) and the allowed treat (ice cream,
-- chips…), picked from ingredients tagged with a `snack_kind`. A recipe (e.g.
-- a homemade cake) works there too.
--
-- Cooking vs. leftovers. A recipe entry with `leftover_of` set is a meal of a
-- batch cooked earlier (Sunday's chili warmed up on Monday): it points at the
-- entry where the dish is cooked, which is always the batch's earliest entry.
-- Only cooking entries put ingredients on the shopping list and carry the
-- dish's cost; leftovers cost nothing. The API keeps batches tidy (a leftover
-- never points at another leftover, and deleting or moving the cooking entry
-- hands the role to the next meal); the cascade is only a safety net.
--
-- `portions`: how many people eat this meal (recipe entries only). Set from
-- the house's `meal_portions` when the entry is created; null follows the
-- house defaults. The recipe's `servings` minus the portions of a batch's
-- meals is what's left over.
create table public.meal_plan_entries (
  id          uuid primary key default gen_random_uuid(),
  house_id    uuid not null references public.houses (id) on delete cascade,
  date        date not null check (date between date '2024-01-01' and date '2024-01-14'),
  meal        text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  -- Deleting a recipe removes it from the plan as well.
  recipe_id   uuid references public.recipes (id) on delete cascade,
  -- Deleting an ingredient removes its product entries as well.
  ingredient_id uuid references public.ingredients (id) on delete cascade,
  quantity    numeric check (quantity is null or quantity > 0),
  unit        text references public.units (code),
  leftover_of uuid references public.meal_plan_entries (id) on delete cascade,
  portions    integer,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint meal_plan_entries_one_kind check (num_nonnulls(recipe_id, ingredient_id) = 1),
  constraint meal_plan_entries_amount_needs_ingredient
    check (ingredient_id is not null or (quantity is null and unit is null)),
  constraint meal_plan_entries_leftover_needs_recipe
    check (leftover_of is null or (recipe_id is not null and leftover_of <> id)),
  constraint meal_plan_entries_portions_check
    check (portions is null or (recipe_id is not null and portions between 1 and 50))
);

create index ingredients_house_id_idx on public.ingredients (house_id);
-- Case-insensitive uniqueness so "Eggs"/"eggs" resolve to a single ingredient.
create unique index ingredients_house_name_idx
  on public.ingredients (house_id, lower(name));
create index recipe_ingredients_recipe_id_idx on public.recipe_ingredients (recipe_id);
create index recipe_ingredients_ingredient_id_idx on public.recipe_ingredients (ingredient_id);
create index recipes_house_id_idx on public.recipes (house_id);
create index shopping_list_items_house_id_idx on public.shopping_list_items (house_id);
create index shopping_list_items_ingredient_id_idx on public.shopping_list_items (ingredient_id);
create index house_members_user_id_idx on public.house_members (user_id);
create index house_invites_house_id_idx on public.house_invites (house_id);
create index cook_logs_house_id_idx on public.cook_logs (house_id);
create index cook_logs_recipe_id_idx on public.cook_logs (recipe_id);
create index cook_logs_cooked_at_idx on public.cook_logs (cooked_at);
create index meal_plan_entries_house_date_idx on public.meal_plan_entries (house_id, date);
create index meal_plan_entries_recipe_id_idx on public.meal_plan_entries (recipe_id);
create index meal_plan_entries_ingredient_id_idx on public.meal_plan_entries (ingredient_id);
create index meal_plan_entries_leftover_of_idx on public.meal_plan_entries (leftover_of);

-- ---------------------------------------------------------------------------
-- Membership helper functions
--
-- These are SECURITY DEFINER so they can read `house_members` without being
-- subject to that table's own RLS. That both keeps the policies terse and,
-- crucially, avoids infinite recursion (a house_members policy that queried
-- house_members directly would recurse).
-- ---------------------------------------------------------------------------

create function public.is_house_member(_house_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.house_members m
    where m.house_id = _house_id and m.user_id = auth.uid()
  );
$$;

create function public.is_house_owner(_house_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.house_members m
    where m.house_id = _house_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
  );
$$;

-- ---------------------------------------------------------------------------
-- New users get their own personal house automatically.
-- ---------------------------------------------------------------------------

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_house_id uuid;
begin
  insert into public.houses (name, created_by)
  values ('My Kitchen', new.id)
  returning id into new_house_id;

  insert into public.house_members (house_id, user_id, email, role)
  values (new_house_id, new.id, new.email, 'owner');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Fallback for callers whose personal house is missing (e.g. users who existed
-- before the trigger, or before `0000_cleanup.sql` reset the database: auth
-- users survive a reset, their houses do not). Returns the caller's default
-- house id, creating one if needed. SECURITY DEFINER so the very first
-- membership row can be inserted before any owner-check policy would allow it.
create function public.ensure_personal_house()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select house_id into hid
  from public.house_members
  where user_id = auth.uid()
  order by created_at asc
  limit 1;

  if hid is not null then
    return hid;
  end if;

  insert into public.houses (name, created_by)
  values ('My Kitchen', auth.uid())
  returning id into hid;

  insert into public.house_members (house_id, user_id, email, role)
  values (hid, auth.uid(), auth.email(), 'owner');

  return hid;
end;
$$;

-- Create a new house and make the caller its first owner, atomically.
-- SECURITY DEFINER because the very first membership row must be inserted
-- before the "only owners can add members" policy would allow it.
create function public.create_house(_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.houses (name, created_by)
  values (coalesce(nullif(btrim(_name), ''), 'My Kitchen'), auth.uid())
  returning id into hid;

  insert into public.house_members (house_id, user_id, email, role)
  values (hid, auth.uid(), auth.email(), 'owner');

  return hid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invite preview + acceptance
-- ---------------------------------------------------------------------------

-- Read a minimal preview of an invite without being a member yet. SECURITY
-- DEFINER so a not-yet-member can see which house they're being invited to.
create function public.preview_house_invite(_token text)
returns table (house_name text, role text, valid boolean)
language sql
stable
security definer
set search_path = public
as $$
  select h.name, i.role, (i.expires_at > now()) as valid
  from public.house_invites i
  join public.houses h on h.id = i.house_id
  where i.token = _token;
$$;

-- Accept an invite: adds the caller to the house with the invite's role.
-- SECURITY DEFINER so the caller can insert their own membership row (normal
-- INSERT policy only allows existing owners to add members).
create function public.accept_house_invite(_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.house_invites;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into inv from public.house_invites where token = _token;

  if inv.id is null then
    raise exception 'Invite not found';
  end if;
  if inv.expires_at < now() then
    raise exception 'Invite has expired';
  end if;

  insert into public.house_members (house_id, user_id, email, role)
  values (inv.house_id, auth.uid(), auth.email(), inv.role)
  on conflict (house_id, user_id) do update set role = excluded.role;

  return inv.house_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.units enable row level security;
alter table public.houses enable row level security;
alter table public.house_members enable row level security;
alter table public.house_invites enable row level security;
alter table public.recipes enable row level security;
alter table public.ingredients enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.shopping_list_items enable row level security;
alter table public.cook_logs enable row level security;
alter table public.meal_plan_entries enable row level security;

-- units: a fixed, global lookup. Any authenticated user may read; nobody writes
-- through the API (managed via migrations only).
create policy "units_select" on public.units
  for select using (auth.uid() is not null);

-- houses: any member can read; anyone can create their own; owners manage.
create policy "houses_select" on public.houses
  for select using (public.is_house_member(id));

create policy "houses_insert" on public.houses
  for insert with check (created_by = auth.uid());

create policy "houses_update" on public.houses
  for update using (public.is_house_owner(id)) with check (public.is_house_owner(id));

create policy "houses_delete" on public.houses
  for delete using (public.is_house_owner(id));

-- house_members: members see co-members; owners add/update; owners or the
-- member themselves (leaving) can delete.
create policy "members_select" on public.house_members
  for select using (public.is_house_member(house_id));

create policy "members_insert" on public.house_members
  for insert with check (public.is_house_owner(house_id));

create policy "members_update" on public.house_members
  for update using (public.is_house_owner(house_id)) with check (public.is_house_owner(house_id));

create policy "members_delete" on public.house_members
  for delete using (public.is_house_owner(house_id) or user_id = auth.uid());

-- house_invites: only owners can see/create/revoke invites for their house.
create policy "invites_select" on public.house_invites
  for select using (public.is_house_owner(house_id));

create policy "invites_insert" on public.house_invites
  for insert with check (public.is_house_owner(house_id) and created_by = auth.uid());

create policy "invites_delete" on public.house_invites
  for delete using (public.is_house_owner(house_id));

-- recipes: members read, owners write.
create policy "recipes_select" on public.recipes
  for select using (public.is_house_member(house_id));

create policy "recipes_insert" on public.recipes
  for insert with check (public.is_house_owner(house_id));

create policy "recipes_update" on public.recipes
  for update using (public.is_house_owner(house_id)) with check (public.is_house_owner(house_id));

create policy "recipes_delete" on public.recipes
  for delete using (public.is_house_owner(house_id));

-- ingredients (catalog): members read, owners write. Scoped directly by house.
create policy "ingredients_select" on public.ingredients
  for select using (public.is_house_member(house_id));

create policy "ingredients_insert" on public.ingredients
  for insert with check (public.is_house_owner(house_id));

create policy "ingredients_update" on public.ingredients
  for update using (public.is_house_owner(house_id)) with check (public.is_house_owner(house_id));

create policy "ingredients_delete" on public.ingredients
  for delete using (public.is_house_owner(house_id));

-- recipe_ingredients: access flows through the parent recipe's house.
create policy "recipe_ingredients_select" on public.recipe_ingredients
  for select using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_ingredients.recipe_id and public.is_house_member(r.house_id)
    )
  );

create policy "recipe_ingredients_insert" on public.recipe_ingredients
  for insert with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_ingredients.recipe_id and public.is_house_owner(r.house_id)
    )
  );

create policy "recipe_ingredients_update" on public.recipe_ingredients
  for update using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_ingredients.recipe_id and public.is_house_owner(r.house_id)
    )
  ) with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_ingredients.recipe_id and public.is_house_owner(r.house_id)
    )
  );

create policy "recipe_ingredients_delete" on public.recipe_ingredients
  for delete using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_ingredients.recipe_id and public.is_house_owner(r.house_id)
    )
  );

-- shopping_list_items: members read, owners write.
create policy "shopping_select" on public.shopping_list_items
  for select using (public.is_house_member(house_id));

create policy "shopping_insert" on public.shopping_list_items
  for insert with check (public.is_house_owner(house_id));

create policy "shopping_update" on public.shopping_list_items
  for update using (public.is_house_owner(house_id)) with check (public.is_house_owner(house_id));

create policy "shopping_delete" on public.shopping_list_items
  for delete using (public.is_house_owner(house_id));

-- cook_logs: members read, owners write.
create policy "cook_logs_select" on public.cook_logs
  for select using (public.is_house_member(house_id));

create policy "cook_logs_insert" on public.cook_logs
  for insert with check (public.is_house_owner(house_id));

create policy "cook_logs_delete" on public.cook_logs
  for delete using (public.is_house_owner(house_id));

-- meal_plan_entries: members read, owners write. A recipe entry must point at
-- a recipe of the same house, so a plan never references another house's recipe,
-- and a leftover at an entry of the same house and recipe. (A leftover can't
-- point at a row inserted by the same statement: insert the cooking first.)
create policy "meal_plan_select" on public.meal_plan_entries
  for select using (public.is_house_member(house_id));

create policy "meal_plan_insert" on public.meal_plan_entries
  for insert with check (
    public.is_house_owner(house_id)
    and (
      recipe_id is null
      or exists (
        select 1 from public.recipes r
        where r.id = meal_plan_entries.recipe_id and r.house_id = meal_plan_entries.house_id
      )
    )
    and (
      leftover_of is null
      or exists (
        select 1 from public.meal_plan_entries s
        where s.id = meal_plan_entries.leftover_of
          and s.house_id = meal_plan_entries.house_id
          and s.recipe_id = meal_plan_entries.recipe_id
      )
    )
  );

create policy "meal_plan_update" on public.meal_plan_entries
  for update using (public.is_house_owner(house_id)) with check (
    public.is_house_owner(house_id)
    and (
      recipe_id is null
      or exists (
        select 1 from public.recipes r
        where r.id = meal_plan_entries.recipe_id and r.house_id = meal_plan_entries.house_id
      )
    )
    and (
      leftover_of is null
      or exists (
        select 1 from public.meal_plan_entries s
        where s.id = meal_plan_entries.leftover_of
          and s.house_id = meal_plan_entries.house_id
          and s.recipe_id = meal_plan_entries.recipe_id
      )
    )
  );

create policy "meal_plan_delete" on public.meal_plan_entries
  for delete using (public.is_house_owner(house_id));

-- ---------------------------------------------------------------------------
-- Storage bucket for recipe images (public read).
-- Public read keeps card/detail rendering simple (no signed URLs needed) and
-- lets every house member see the images. Writes/deletes are still restricted
-- to the uploader's own uid folder, e.g. `recipe-images/<uid>/<file>`.
--
-- The storage schema is not reset by `0000_cleanup.sql`, so the bucket and its
-- policies are created idempotently.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('recipe-images', 'recipe-images', true)
on conflict (id) do nothing;

drop policy if exists "recipe_image_objects_owner_insert" on storage.objects;
create policy "recipe_image_objects_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'recipe-images' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "recipe_image_objects_owner_update" on storage.objects;
create policy "recipe_image_objects_owner_update" on storage.objects
  for update using (
    bucket_id = 'recipe-images' and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'recipe-images' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "recipe_image_objects_owner_delete" on storage.objects;
create policy "recipe_image_objects_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'recipe-images' and (storage.foldername(name))[1] = auth.uid()::text
  );
