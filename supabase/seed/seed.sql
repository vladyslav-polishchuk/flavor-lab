-- Flavor Lab - sample seed data
-- --------------------------------------------------------------------------
-- Because every row is owned by an authenticated user (FK to auth.users),
-- seed data must be attached to a real user. So:
--   1. Start the app and sign in once (magic link) to create your user.
--   2. Set the email below to that address (or leave it blank to use the
--      first/oldest user in the project).
--   3. Run this file in the Supabase SQL editor.
--
-- Re-running is safe: it clears this user's existing recipes / pantry /
-- shopping list first, then re-inserts the samples.
-- --------------------------------------------------------------------------

do $$
declare
  -- 👇 Put your login email here, or leave '' to auto-pick the first user.
  target_email text := 'gm.vpolishchuk@gmail.com';
  uid uuid;
  r_pelmeni uuid;
  r_herring uuid;
  r_shrimp uuid;
begin
  if target_email <> '' then
    select id into uid from auth.users where email = target_email limit 1;
  else
    select id into uid from auth.users order by created_at asc limit 1;
  end if;

  if uid is null then
    raise exception 'No matching user found. Sign in to the app once, then run this seed.';
  end if;

  -- Clean slate for this user (ingredients cascade with their recipes).
  delete from public.shopping_list_items where user_id = uid;
  delete from public.stock_items where user_id = uid;
  delete from public.recipes where user_id = uid;

  ---------------------------------------------------------------------------
  -- Recipes + ingredients
  ---------------------------------------------------------------------------

  insert into public.recipes (user_id, title, description, instructions, servings)
  values (
    uid,
    'Пельмені',
    'Класичні пельмені зі сметаною та вершковим маслом.',
    E'1. Закип''ятіть підсолену воду й відваріть пельмені.\n2. Відкиньте на друшляк, заправте вершковим маслом.\n3. Подавайте зі сметаною, за смаком додайте оцту.',
    2
  )
  returning id into r_pelmeni;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_pelmeni, 'Пельмені', 500, 'г'),
    (r_pelmeni, 'Сметана', 200, 'г'),
    (r_pelmeni, 'Вершкове масло', 30, 'г'),
    (r_pelmeni, 'Сіль', 1, 'дрібка'),
    (r_pelmeni, 'Оцет', 1, 'ст. л.');

  insert into public.recipes (user_id, title, description, instructions, servings)
  values (
    uid,
    'Оселедець із картопляним пюре та червоною цибулею',
    'Ситна класика: ніжне пюре, солоний оселедець і маринована червона цибуля.',
    E'1. Відваріть картоплю в підсоленій воді, зробіть пюре з молоком і маслом.\n2. Наріжте оселедець і червону цибулю, замаринуйте цибулю в оцті.\n3. Подавайте оселедець із пюре та цибулею.',
    3
  )
  returning id into r_herring;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_herring, 'Оселедець', 1, 'шт'),
    (r_herring, 'Картопля', 800, 'г'),
    (r_herring, 'Молоко', 150, 'мл'),
    (r_herring, 'Сіль', 1, 'дрібка'),
    (r_herring, 'Вершкове масло', 40, 'г'),
    (r_herring, 'Червона цибуля', 1, 'шт'),
    (r_herring, 'Оцет', 2, 'ст. л.');

  insert into public.recipes (user_id, title, description, instructions, servings)
  values (
    uid,
    'Креветки з пивом',
    'Великі креветки до холодного пива — ідеально для вечірки.',
    E'1. Відваріть креветки в підсоленій воді, збризніть лаймом.\n2. Подавайте з соєвим соусом для вмочування.\n3. Запивайте холодним пивом, на десерт — шоколад.',
    4
  )
  returning id into r_shrimp;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_shrimp, 'Креветки', 2, 'кг'),
    (r_shrimp, 'Пиво «Корона»', 4, 'шт'),
    (r_shrimp, 'Лайм', 1, 'шт'),
    (r_shrimp, 'Соєвий соус', 50, 'мл'),
    (r_shrimp, 'Шоколад «Кіндер»', 1, 'шт');

  ---------------------------------------------------------------------------
  -- Pantry stock (some overlap with recipes so the shopping list is useful)
  ---------------------------------------------------------------------------

  insert into public.stock_items (user_id, name, quantity, unit) values
    (uid, 'Olive oil', 1, 'bottle'),
    (uid, 'Onion', 3, 'piece'),
    (uid, 'Garlic', 1, 'pack'),
    (uid, 'Rice', 1000, 'g'),
    (uid, 'Flour', 500, 'g'),
    (uid, 'Egg', 6, 'piece'),
    (uid, 'Milk', 1000, 'ml');

  ---------------------------------------------------------------------------
  -- A starter shopping list
  ---------------------------------------------------------------------------

  insert into public.shopping_list_items (user_id, name, quantity, unit, checked) values
    (uid, 'Canned tomatoes', 800, 'g', false),
    (uid, 'Fresh basil', 1, 'pack', false),
    (uid, 'Chicken breast', 500, 'g', false),
    (uid, 'Bell pepper', 2, 'piece', false);

end $$;
