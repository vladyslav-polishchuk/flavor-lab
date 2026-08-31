-- Flavor Lab schema
-- Run this in the Supabase SQL editor (or via the Supabase CLI) for your project.
-- Every table is scoped to the authenticated user via Row Level Security so a
-- user can only ever read/write their own rows.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.recipes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  title         text not null,
  description   text,
  instructions  text,
  created_at    timestamptz not null default now()
);

create table if not exists public.ingredients (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references public.recipes (id) on delete cascade,
  name       text not null,
  quantity   numeric,
  unit       text
);

create table if not exists public.stock_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  quantity    numeric not null default 0,
  unit        text,
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.shopping_list_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  quantity   numeric,
  unit       text,
  checked    boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.receipts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  image_path  text,
  parsed_json jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists ingredients_recipe_id_idx on public.ingredients (recipe_id);
create index if not exists recipes_user_id_idx on public.recipes (user_id);
create index if not exists stock_items_user_id_idx on public.stock_items (user_id);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.recipes enable row level security;
alter table public.ingredients enable row level security;
alter table public.stock_items enable row level security;
alter table public.shopping_list_items enable row level security;
alter table public.receipts enable row level security;

-- recipes: owner-only
create policy "recipes_owner" on public.recipes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ingredients: access controlled through the parent recipe's owner
create policy "ingredients_via_recipe" on public.ingredients
  for all using (
    exists (
      select 1 from public.recipes r
      where r.id = ingredients.recipe_id and r.user_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.recipes r
      where r.id = ingredients.recipe_id and r.user_id = auth.uid()
    )
  );

create policy "stock_owner" on public.stock_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "shopping_owner" on public.shopping_list_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "receipts_owner" on public.receipts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Storage bucket for receipt images (private)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

-- Users may only touch objects under a folder named after their own uid,
-- e.g. `receipts/<uid>/<file>`.
create policy "receipt_objects_owner_select" on storage.objects
  for select using (
    bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "receipt_objects_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "receipt_objects_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text
  );
