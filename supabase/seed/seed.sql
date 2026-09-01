-- Flavor Lab - sample seed data
-- --------------------------------------------------------------------------
-- Data now belongs to a "house" (shared kitchen) rather than a single user.
-- Every auth user automatically gets a personal house on sign-up (see the
-- on_auth_user_created trigger in the migration), so this seed simply looks up
-- that house and fills it with samples. So:
--   1. Start the app and sign in once (magic link) to create your user + house.
--   2. Set the email below to that address (or leave it blank to use the
--      first/oldest user in the project).
--   3. Run this file in the Supabase SQL editor.
--
-- Re-running is safe: it clears this house's existing recipes / pantry /
-- shopping list first, then re-inserts the samples.
--
-- Ingredients are now normalized: recipe lines, prices and pantry stock all
-- reference a shared, house-scoped `ingredients` catalog. The helper below
-- (`seed_ingredient`) upserts a catalog row by name and returns its id, so the
-- sample inserts can stay readable while still using foreign keys.
-- --------------------------------------------------------------------------

-- Find-or-create a catalog ingredient for a house, returning its id. Matching
-- is case-insensitive to mirror the `ingredients (house_id, lower(name))`
-- unique index. Dropped at the end of this script.
create or replace function public.seed_ingredient(_house uuid, _name text)
returns uuid
language plpgsql
as $fn$
declare
  iid uuid;
begin
  select id into iid
  from public.ingredients
  where house_id = _house and lower(name) = lower(btrim(_name))
  limit 1;

  if iid is null then
    insert into public.ingredients (house_id, name)
    values (_house, btrim(_name))
    returning id into iid;
  end if;

  return iid;
end;
$fn$;

do $$
declare
  -- 👇 Put your login email here, or leave '' to auto-pick the first user.
  target_email text := 'gm.vpolishchuk@gmail.com';
  uid uuid;
  hid uuid;
  r_pelmeni uuid;
  r_herring uuid;
  r_shrimp uuid;
  r_grechka uuid;
  r_draniki uuid;
  r_puree uuid;
  r_rice uuid;
  r_sandwich uuid;
  r_pizza uuid;
  r_carbonara uuid;
  r_tacos uuid;
  r_hearts uuid;
  r_rabbit uuid;
begin
  if target_email <> '' then
    select id into uid from auth.users where email = target_email limit 1;
  else
    select id into uid from auth.users order by created_at asc limit 1;
  end if;

  if uid is null then
    raise exception 'No matching user found. Sign in to the app once, then run this seed.';
  end if;

  -- Find the user's house (created by the sign-up trigger), or create one if
  -- this user predates the trigger.
  select h.id into hid
  from public.houses h
  join public.house_members m on m.house_id = h.id and m.user_id = uid
  order by h.created_at asc
  limit 1;

  if hid is null then
    insert into public.houses (name, created_by) values ('My Kitchen', uid)
    returning id into hid;
    insert into public.house_members (house_id, user_id, email, role)
    values (hid, uid, target_email, 'owner')
    on conflict (house_id, user_id) do nothing;
  end if;

  update public.houses set currency = 'PLN' where id = hid;

  -- Clean slate for this house. Deleting recipes cascades to their lines;
  -- deleting catalog ingredients cascades to recipe lines and shopping list
  -- items that reference them. Stock and price now live on `ingredients`, so
  -- clearing the catalog clears those too.
  delete from public.recipes where house_id = hid;
  delete from public.ingredients where house_id = hid;

  ---------------------------------------------------------------------------
  -- Recipes + ingredients
  ---------------------------------------------------------------------------
  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Пельмені',
    'Класичні пельмені зі сметаною та вершковим маслом.',
    E'1. Закип''ятіть підсолену воду й відваріть пельмені.\n2. Відкиньте на друшляк, заправте вершковим маслом.\n3. Подавайте зі сметаною, за смаком додайте оцту.',
    2,
    15,
    array['56b10742-db56-490f-bda8-931a741575f8/11f8c3cb-31bf-40f3-b645-1550ae781a4f.jpg']
  )
  returning id into r_pelmeni;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_pelmeni, public.seed_ingredient(hid, 'Пельмені'), 600, 'g'),
    (r_pelmeni, public.seed_ingredient(hid, 'Сметана'), 150, 'g'),
    (r_pelmeni, public.seed_ingredient(hid, 'Вершкове масло'), 20, 'g'),
    (r_pelmeni, public.seed_ingredient(hid, 'Сіль'), 1, 'tbsp'),
    (r_pelmeni, public.seed_ingredient(hid, 'Оцет'), 3, 'tbsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Оселедець із картопляним пюре',
    'Ситна класика: ніжне пюре, солоний оселедець і маринована червона цибуля.',
    E'1. Відваріть картоплю в підсоленій воді, зробіть пюре з молоком і маслом.\n2. Наріжте оселедець і червону цибулю, замаринуйте цибулю в оцті.\n3. Подавайте оселедець із пюре та цибулею.',
    2,
    40,
    array['56b10742-db56-490f-bda8-931a741575f8/cecc6c01-a26a-43bb-b72b-0d176d4f342e.jpg']
  )
  returning id into r_herring;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_herring, public.seed_ingredient(hid, 'Оселедець'), 1, 'pieces'),
    (r_herring, public.seed_ingredient(hid, 'Картопля'), 500, 'g'),
    (r_herring, public.seed_ingredient(hid, 'Молоко'), 150, 'ml'),
    (r_herring, public.seed_ingredient(hid, 'Вершкове масло'), 40, 'g'),
    (r_herring, public.seed_ingredient(hid, 'Червона цибуля'), 1, 'pieces'),
    (r_herring, public.seed_ingredient(hid, 'Сіль'), 1, 'tbsp'),
    (r_herring, public.seed_ingredient(hid, 'Оцет'), 3, 'tbsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Креветки з пивом',
    'Великі креветки до холодного пива — ідеально для перегляду кіно.',
    E'1. Відваріть креветки в підсоленій воді.\n2. Подавайте з соєвим соусом для вмочування.\n3. Запивайте холодним пивом, на десерт — шоколад.',
    2,
    20,
    array['56b10742-db56-490f-bda8-931a741575f8/b6a212a3-b398-4f8e-91a2-154431b11bb7.jpg']
  )
  returning id into r_shrimp;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_shrimp, public.seed_ingredient(hid, 'Креветки'), 1.75, 'kg'),
    (r_shrimp, public.seed_ingredient(hid, 'Пиво «Корона»'), 4, 'pieces'),
    (r_shrimp, public.seed_ingredient(hid, 'Лайм'), 1, 'pieces'),
    (r_shrimp, public.seed_ingredient(hid, 'Соєвий соус'), 50, 'ml'),
    (r_shrimp, public.seed_ingredient(hid, 'Шоколад «Кіндер»'), 1, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Курячі ніжки з гарніром',
    'Ситна вечеря: розсипчаста гречка, рум''яні ніжки з аерогриля та свіжі помідори з бальзаміком.',
    E'1. Відваріть гречку в підсоленій воді.\n2. Запечіть курячі ніжки в аерогрилі до рум''яної скоринки.\n3. Наріжте помідори, збризніть оливковою олією та бальзаміком, посоліть.',
    2,
    45,
    array['56b10742-db56-490f-bda8-931a741575f8/bb17443b-7b24-4628-9ead-103557dd58a5.jpg']
  )
  returning id into r_grechka;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_grechka, public.seed_ingredient(hid, 'Гречка'), 100, 'g'),
    (r_grechka, public.seed_ingredient(hid, 'Курячі ніжки'), 4, 'pieces'),
    (r_grechka, public.seed_ingredient(hid, 'Томати'), 2, 'pieces'),
    (r_grechka, public.seed_ingredient(hid, 'Бальзамічний оцет'), 2, 'tbsp'),
    (r_grechka, public.seed_ingredient(hid, 'Оливкова олія'), 1, 'tbsp'),
    (r_grechka, public.seed_ingredient(hid, 'Сіль'), 1, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Деруни зі сметаною',
    'Хрусткі картопляні деруни, подані зі сметаною.',
    E'1. Натріть картоплю й цибулю, відіжміть зайву рідину.\n2. Змішайте з яйцем, борошном і сіллю.\n3. Обсмажте на олії до золотистої скоринки, подавайте зі сметаною.',
    3,
    30,
    array['56b10742-db56-490f-bda8-931a741575f8/b08fdec8-f813-45a7-8b32-b5efd580fdf8.jpg']
  )
  returning id into r_draniki;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_draniki, public.seed_ingredient(hid, 'Картопля'), 800, 'g'),
    (r_draniki, public.seed_ingredient(hid, 'Цибуля'), 1, 'pieces'),
    (r_draniki, public.seed_ingredient(hid, 'Яйця'), 1, 'pieces'),
    (r_draniki, public.seed_ingredient(hid, 'Борошно'), 3, 'tbsp'),
    (r_draniki, public.seed_ingredient(hid, 'Сіль'), 1, 'pieces'),
    (r_draniki, public.seed_ingredient(hid, 'Олія'), 50, 'ml'),
    (r_draniki, public.seed_ingredient(hid, 'Сметана'), 200, 'g');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Пюре з лососем',
    'Ніжне картопляне пюре із запеченим філе лосося.',
    E'1. Відваріть картоплю, зробіть пюре з молоком і маслом.\n2. Запечіть лосось із сіллю, перцем і лимоном.\n3. Подавайте лосось на пюре.',
    2,
    35,
    array['56b10742-db56-490f-bda8-931a741575f8/c50d441b-b2ef-4e23-a8e5-8387588db221.jpg']
  )
  returning id into r_puree;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_puree, public.seed_ingredient(hid, 'Картопля'), 700, 'g'),
    (r_puree, public.seed_ingredient(hid, 'Молоко'), 150, 'ml'),
    (r_puree, public.seed_ingredient(hid, 'Вершкове масло'), 40, 'g'),
    (r_puree, public.seed_ingredient(hid, 'Філе лосося'), 300, 'g'),
    (r_puree, public.seed_ingredient(hid, 'Лимон'), 0.5, 'pieces'),
    (r_puree, public.seed_ingredient(hid, 'Сіль'), 1, 'pieces'),
    (r_puree, public.seed_ingredient(hid, 'Чорний перець'), 1, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Рис з яйцями, норі та соусом',
    'Швидка миска рису з яйцями, листами норі та соєвим соусом.',
    E'1. Відваріть рис.\n2. Приготуйте яєчню або відваріть яйця.\n3. Зберіть миску: рис, яйця, нарізані норі, полийте соусом.',
    2,
    20,
    array['56b10742-db56-490f-bda8-931a741575f8/c88bd757-12e3-4cf4-8fca-386502c90f89.jpg']
  )
  returning id into r_rice;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_rice, public.seed_ingredient(hid, 'Рис'), 200, 'g'),
    (r_rice, public.seed_ingredient(hid, 'Яйця'), 2, 'pieces'),
    (r_rice, public.seed_ingredient(hid, 'Норі'), 2, 'pieces'),
    (r_rice, public.seed_ingredient(hid, 'Соєвий соус'), 3, 'tbsp'),
    (r_rice, public.seed_ingredient(hid, 'Кунжутна олія'), 1, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Бутерброди з авокадо, лососем, крем-сиром, яйцем пашот і кунжутом',
    'Святкові тости з авокадо, слабосоленим лососем, крем-сиром і яйцем пашот.',
    E'1. Підсмажте хліб, намажте крем-сиром.\n2. Викладіть авокадо й лосось.\n3. Зверху — яйце пашот, посипте кунжутом і сіллю.',
    2,
    15,
    array['56b10742-db56-490f-bda8-931a741575f8/d3b74a81-66e9-494d-96cf-634fc67762b8.jpg']
  )
  returning id into r_sandwich;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_sandwich, public.seed_ingredient(hid, 'Хліб'), 4, 'pieces'),
    (r_sandwich, public.seed_ingredient(hid, 'Авокадо'), 1, 'pieces'),
    (r_sandwich, public.seed_ingredient(hid, 'Слабосолений лосось'), 150, 'g'),
    (r_sandwich, public.seed_ingredient(hid, 'Крем-сир'), 100, 'g'),
    (r_sandwich, public.seed_ingredient(hid, 'Яйця'), 2, 'pieces'),
    (r_sandwich, public.seed_ingredient(hid, 'Кунжут'), 1, 'tbsp'),
    (r_sandwich, public.seed_ingredient(hid, 'Сіль'), 1, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Піца Маргарита',
    'Класична піца з томатним соусом, моцарелою та свіжим базиліком.',
    E'1. Розкачайте тісто, змастіть томатним соусом.\n2. Розкладіть моцарелу.\n3. Запікайте до готовності, прикрасьте базиліком і оливковою олією.',
    2,
    25,
    array['56b10742-db56-490f-bda8-931a741575f8/97a3020c-c2c7-4c7e-9549-01927d4abddf.jpg']
  )
  returning id into r_pizza;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_pizza, public.seed_ingredient(hid, 'Тісто для піци'), 1, 'pieces'),
    (r_pizza, public.seed_ingredient(hid, 'Томатний соус'), 150, 'ml'),
    (r_pizza, public.seed_ingredient(hid, 'Моцарела'), 200, 'g'),
    (r_pizza, public.seed_ingredient(hid, 'Свіжий базилік'), 1, 'pieces'),
    (r_pizza, public.seed_ingredient(hid, 'Оливкова олія'), 1, 'tbsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Паста карбонара',
    'Кремова карбонара, яйцями та пармезаном.',
    E'1. Відваріть спагеті al dente.\n2. Обсмажте гуанчіале, змішайте яйця з пармезаном.\n3. Поєднайте пасту з яєчною сумішшю та беконом, поперчіть.',
    2,
    25,
    array['56b10742-db56-490f-bda8-931a741575f8/7ae84804-581d-4a44-8bf8-62f3a45b93d5.jpg']
  )
  returning id into r_carbonara;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_carbonara, public.seed_ingredient(hid, 'Спагеті'), 200, 'g'),
    (r_carbonara, public.seed_ingredient(hid, 'Яйця'), 2, 'pieces'),
    (r_carbonara, public.seed_ingredient(hid, 'Пармезан'), 60, 'g'),
    (r_carbonara, public.seed_ingredient(hid, 'Чорний перець'), 1, 'pieces'),
    (r_carbonara, public.seed_ingredient(hid, 'Сіль'), 1, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Тако з креветками та пивом «Корона»',
    'Тако з обсмаженими креветками, свіжими овочами та холодним пивом.',
    E'1. Обсмажте креветки зі спеціями та лаймом.\n2. Прогрійте тортильї, наповніть креветками та овочами.\n3. Подавайте з пивом «Корона».',
    3,
    25,
    array['56b10742-db56-490f-bda8-931a741575f8/7865a5e7-81c4-46d6-a7f4-03366df42df2.jpg']
  )
  returning id into r_tacos;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_tacos, public.seed_ingredient(hid, 'Креветки'), 500, 'g'),
    (r_tacos, public.seed_ingredient(hid, 'Тортильї'), 6, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Лайм'), 1, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Червона цибуля'), 1, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Кінза'), 1, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Пиво «Корона»'), 2, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Курячі серця з картопляним пюре',
    'Тушковані курячі серця з цибулею у сметанному соусі, подані з картопляним пюре.',
    E'1. Обсмажте курячі серця з цибулею.\n2. Додайте сметану та спеції, тушкуйте до м''якості.\n3. Подавайте з картопляним пюре.',
    2,
    40,
    array['56b10742-db56-490f-bda8-931a741575f8/b78dcbc3-aa55-4efb-ab99-2b9f76693472.jpg']
  )
  returning id into r_hearts;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_hearts, public.seed_ingredient(hid, 'Курячі серця'), 500, 'g'),
    (r_hearts, public.seed_ingredient(hid, 'Цибуля'), 1, 'pieces'),
    (r_hearts, public.seed_ingredient(hid, 'Сметана'), 150, 'g'),
    (r_hearts, public.seed_ingredient(hid, 'Олія'), 2, 'tbsp'),
    (r_hearts, public.seed_ingredient(hid, 'Сіль'), 1, 'pieces'),
    (r_hearts, public.seed_ingredient(hid, 'Чорний перець'), 1, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Печені кролячі ніжки із салатом із томатів, руколи, авокадо та моцарели',
    'Запечені кролячі ніжки з легким салатом із томатів, руколи, авокадо та моцарели.',
    E'1. Запечіть кролячі ніжки з часником і травами.\n2. Наріжте томати, авокадо та моцарелу, додайте руколу.\n3. Заправте салат оливковою олією, подавайте з ніжками.',
    2,
    60,
    array['56b10742-db56-490f-bda8-931a741575f8/e88e8114-6d9a-4086-8652-2e90c2d90011.jpg']
  )
  returning id into r_rabbit;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_rabbit, public.seed_ingredient(hid, 'Кролячі ніжки'), 2, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Часник'), 3, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Томати'), 2, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Рукола'), 1, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Авокадо'), 1, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Моцарела'), 125, 'g'),
    (r_rabbit, public.seed_ingredient(hid, 'Оливкова олія'), 2, 'tbsp'),
    (r_rabbit, public.seed_ingredient(hid, 'Сіль'), 1, 'pieces');

  ---------------------------------------------------------------------------
  -- Ingredient stock + prices (typical, non-sale prices in the house currency).
  ---------------------------------------------------------------------------
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 4,    price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Картопля');
  update public.ingredients set stock_quantity = 3,    stock_unit = 'l',      price = 5,    price_quantity = 1,    price_unit = 'l'      where id = public.seed_ingredient(hid, 'Молоко');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 40,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Вершкове масло');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 12,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Сметана');
  update public.ingredients set stock_quantity = 6,    stock_unit = 'pieces', price = 1.1,  price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Яйця');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Цибуля');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.2,  price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Червона цибуля');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.5,  price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Часник');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'l',      price = 30,   price_quantity = 1,    price_unit = 'l'      where id = public.seed_ingredient(hid, 'Оливкова олія');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'l',      price = 8,    price_quantity = 1,    price_unit = 'l'      where id = public.seed_ingredient(hid, 'Олія');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 3,    price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Борошно');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 6,    price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Рис');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 8,    price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Гречка');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 8,    price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Спагеті');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.5,  price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Томати');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 5,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Авокадо');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.5,  price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Лимон');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 2,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Лайм');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 80,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Філе лосося');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 120,  price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Слабосолений лосось');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 32,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Моцарела');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 90,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Пармезан');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 45,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Креветки');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 4,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Курячі ніжки');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 14,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Курячі серця');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 18,   price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Кролячі ніжки');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Тортильї');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 0.4,  price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Хліб');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 50,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Крем-сир');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.5,  price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Норі');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 6,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Пиво «Корона»');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 10,   price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Оселедець');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'l',      price = 40,   price_quantity = 1,    price_unit = 'l'      where id = public.seed_ingredient(hid, 'Соєвий соус');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'l',      price = 12,   price_quantity = 1,    price_unit = 'l'      where id = public.seed_ingredient(hid, 'Томатний соус');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 7,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Тісто для піци');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 6,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Свіжий базилік');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 5,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Рукола');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 4,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Кінза');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 30,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Кунжут');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'l',      price = 60,   price_quantity = 1,    price_unit = 'l'      where id = public.seed_ingredient(hid, 'Кунжутна олія');
  update public.ingredients set stock_quantity = 0.5,  stock_unit = 'kg',     price = 5,    price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Сіль');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 0.2,  price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Чорний перець');
  update public.ingredients set stock_quantity = 0.2,  stock_unit = 'l',      price = 6,    price_quantity = 1,    price_unit = 'l'      where id = public.seed_ingredient(hid, 'Оцет');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'l',      price = 30,   price_quantity = 1,    price_unit = 'l'      where id = public.seed_ingredient(hid, 'Бальзамічний оцет');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 30,   price_quantity = 1,    price_unit = 'kg'     where id = public.seed_ingredient(hid, 'Пельмені');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 5,    price_quantity = 1,    price_unit = 'pieces' where id = public.seed_ingredient(hid, 'Шоколад «Кіндер»');

end $$;

-- Clean up the temporary helper.
drop function if exists public.seed_ingredient(uuid, text);
