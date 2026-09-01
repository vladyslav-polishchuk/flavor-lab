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
-- --------------------------------------------------------------------------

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

  -- Clean slate for this house (ingredients cascade with their recipes).
  delete from public.shopping_list_items where house_id = hid;
  delete from public.stock_items where house_id = hid;
  delete from public.ingredient_prices where house_id = hid;
  delete from public.recipes where house_id = hid;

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_pelmeni, 'Пельмені', 500, 'g'),
    (r_pelmeni, 'Сметана', 200, 'g'),
    (r_pelmeni, 'Вершкове масло', 30, 'g'),
    (r_pelmeni, 'Сіль', 1, 'tbsp'),
    (r_pelmeni, 'Оцет', 3, 'tbsp');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_herring, 'Оселедець', 1, 'pieces'),
    (r_herring, 'Картопля', 500, 'g'),
    (r_herring, 'Молоко', 150, 'ml'),
    (r_herring, 'Вершкове масло', 40, 'g'),
    (r_herring, 'Червона цибуля', 1, 'pieces'),
    (r_herring, 'Сіль', 1, 'tbsp'),
    (r_herring, 'Оцет', 2, 'tbsp');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_shrimp, 'Креветки', 2, 'kg'),
    (r_shrimp, 'Пиво «Корона»', 4, 'pieces'),
    (r_shrimp, 'Лайм', 1, 'pieces'),
    (r_shrimp, 'Соєвий соус', 50, 'ml'),
    (r_shrimp, 'Шоколад «Кіндер»', 1, 'pieces');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_grechka, 'Гречка', 200, 'g'),
    (r_grechka, 'Курячі ніжки', 4, 'pieces'),
    (r_grechka, 'Помідори', 2, 'pieces'),
    (r_grechka, 'Бальзамічний оцет', 2, 'tbsp'),
    (r_grechka, 'Оливкова олія', 1, 'tbsp'),
    (r_grechka, 'Сіль', 1, 'pieces');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_draniki, 'Картопля', 800, 'g'),
    (r_draniki, 'Цибуля', 1, 'pieces'),
    (r_draniki, 'Яйце', 1, 'pieces'),
    (r_draniki, 'Борошно', 3, 'tbsp'),
    (r_draniki, 'Сіль', 1, 'pieces'),
    (r_draniki, 'Олія', 50, 'ml'),
    (r_draniki, 'Сметана', 200, 'g');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_puree, 'Картопля', 700, 'g'),
    (r_puree, 'Молоко', 150, 'ml'),
    (r_puree, 'Вершкове масло', 40, 'g'),
    (r_puree, 'Філе лосося', 300, 'g'),
    (r_puree, 'Лимон', 0.5, 'pieces'),
    (r_puree, 'Сіль', 1, 'pieces'),
    (r_puree, 'Перець', 1, 'pieces');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_rice, 'Рис', 200, 'g'),
    (r_rice, 'Яйця', 2, 'pieces'),
    (r_rice, 'Норі', 2, 'pieces'),
    (r_rice, 'Соєвий соус', 3, 'tbsp'),
    (r_rice, 'Кунжутна олія', 1, 'tsp');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_sandwich, 'Хліб', 4, 'pieces'),
    (r_sandwich, 'Авокадо', 1, 'pieces'),
    (r_sandwich, 'Слабосолений лосось', 150, 'g'),
    (r_sandwich, 'Крем-сир', 100, 'g'),
    (r_sandwich, 'Яйця', 2, 'pieces'),
    (r_sandwich, 'Кунжут', 1, 'tbsp'),
    (r_sandwich, 'Сіль', 1, 'pieces');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_pizza, 'Тісто для піци', 1, 'pieces'),
    (r_pizza, 'Томатний соус', 150, 'ml'),
    (r_pizza, 'Моцарела', 200, 'g'),
    (r_pizza, 'Свіжий базилік', 1, 'pieces'),
    (r_pizza, 'Оливкова олія', 1, 'tbsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Паста карбонара',
    'Кремова карбонара з гуанчіале, яйцями та пармезаном.',
    E'1. Відваріть спагеті al dente.\n2. Обсмажте гуанчіале, змішайте яйця з пармезаном.\n3. Поєднайте пасту з яєчною сумішшю та беконом, поперчіть.',
    2,
    25,
    array['56b10742-db56-490f-bda8-931a741575f8/7ae84804-581d-4a44-8bf8-62f3a45b93d5.jpg']
  )
  returning id into r_carbonara;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_carbonara, 'Спагеті', 200, 'g'),
    (r_carbonara, 'Гуанчіале', 120, 'g'),
    (r_carbonara, 'Яйця', 2, 'pieces'),
    (r_carbonara, 'Пармезан', 60, 'g'),
    (r_carbonara, 'Чорний перець', 1, 'pieces'),
    (r_carbonara, 'Сіль', 1, 'pieces');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_tacos, 'Креветки', 500, 'g'),
    (r_tacos, 'Тортильї', 6, 'pieces'),
    (r_tacos, 'Лайм', 1, 'pieces'),
    (r_tacos, 'Червона цибуля', 1, 'pieces'),
    (r_tacos, 'Кінза', 1, 'pieces'),
    (r_tacos, 'Пиво «Корона»', 2, 'pieces');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_hearts, 'Курячі серця', 500, 'g'),
    (r_hearts, 'Цибуля', 1, 'pieces'),
    (r_hearts, 'Сметана', 150, 'g'),
    (r_hearts, 'Олія', 2, 'tbsp'),
    (r_hearts, 'Сіль', 1, 'pieces'),
    (r_hearts, 'Перець', 1, 'pieces');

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

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_rabbit, 'Кролячі ніжки', 2, 'pieces'),
    (r_rabbit, 'Часник', 3, 'pieces'),
    (r_rabbit, 'Томати', 2, 'pieces'),
    (r_rabbit, 'Рукола', 1, 'pieces'),
    (r_rabbit, 'Авокадо', 1, 'pieces'),
    (r_rabbit, 'Моцарела', 125, 'g'),
    (r_rabbit, 'Оливкова олія', 2, 'tbsp'),
    (r_rabbit, 'Сіль', 1, 'pieces');

  ---------------------------------------------------------------------------
  -- Pantry stock (some overlap with recipes so the shopping list is useful)
  ---------------------------------------------------------------------------

  insert into public.stock_items (house_id, name, quantity, unit) values
    (hid, 'Olive oil', 1, 'pieces'),
    (hid, 'Onion', 3, 'pieces'),
    (hid, 'Garlic', 1, 'pieces'),
    (hid, 'Rice', 1000, 'g'),
    (hid, 'Flour', 500, 'g'),
    (hid, 'Egg', 6, 'pieces'),
    (hid, 'Milk', 1000, 'ml');

  ---------------------------------------------------------------------------
  -- A starter shopping list
  ---------------------------------------------------------------------------

  insert into public.shopping_list_items (house_id, name, quantity, unit, checked) values
    (hid, 'Canned tomatoes', 800, 'g', false),
    (hid, 'Fresh basil', 1, 'pieces', false),
    (hid, 'Chicken breast', 500, 'g', false),
    (hid, 'Bell pepper', 2, 'pieces', false);

  ---------------------------------------------------------------------------
  -- Ingredient price catalog (typical, non-sale prices in the house currency)
  --
  -- Prices are house-scoped and reused across every recipe by name. Each entry
  -- is a `price` for a reference `quantity` + `unit`; estimated dish cost scales
  -- that to the recipe's ingredient quantity when the unit matches. Names/units
  -- deliberately mirror the seeded recipes above so costs are populated.
  ---------------------------------------------------------------------------

  insert into public.ingredient_prices (house_id, name, price, quantity, unit) values
    (hid, 'Картопля', 40, 1000, 'g'),
    (hid, 'Молоко', 40, 1000, 'ml'),
    (hid, 'Вершкове масло', 120, 200, 'g'),
    (hid, 'Сметана', 60, 350, 'g'),
    (hid, 'Яйця', 5, 1, 'pieces'),
    (hid, 'Яйце', 5, 1, 'pieces'),
    (hid, 'Цибуля', 12, 1, 'pieces'),
    (hid, 'Червона цибуля', 15, 1, 'pieces'),
    (hid, 'Часник', 3, 1, 'pieces'),
    (hid, 'Оливкова олія', 8, 1, 'tbsp'),
    (hid, 'Олія', 3, 1, 'tbsp'),
    (hid, 'Борошно', 2, 1, 'tbsp'),
    (hid, 'Рис', 60, 1000, 'g'),
    (hid, 'Гречка', 55, 1000, 'g'),
    (hid, 'Спагеті', 50, 500, 'g'),
    (hid, 'Помідори', 20, 1, 'pieces'),
    (hid, 'Томати', 20, 1, 'pieces'),
    (hid, 'Авокадо', 45, 1, 'pieces'),
    (hid, 'Лимон', 18, 1, 'pieces'),
    (hid, 'Лайм', 25, 1, 'pieces'),
    (hid, 'Філе лосося', 900, 1000, 'g'),
    (hid, 'Слабосолений лосось', 1200, 1000, 'g'),
    (hid, 'Моцарела', 180, 1000, 'g'),
    (hid, 'Пармезан', 600, 1000, 'g'),
    (hid, 'Гуанчіале', 700, 1000, 'g'),
    (hid, 'Креветки', 500, 1000, 'g'),
    (hid, 'Курячі ніжки', 25, 1, 'pieces'),
    (hid, 'Курячі серця', 120, 1000, 'g'),
    (hid, 'Кролячі ніжки', 90, 1, 'pieces'),
    (hid, 'Тортильї', 12, 1, 'pieces'),
    (hid, 'Хліб', 4, 1, 'pieces'),
    (hid, 'Крем-сир', 90, 300, 'g'),
    (hid, 'Норі', 10, 1, 'pieces'),
    (hid, 'Пиво «Корона»', 45, 1, 'pieces'),
    (hid, 'Оселедець', 60, 1, 'pieces'),
    (hid, 'Соєвий соус', 3, 1, 'tbsp'),
    (hid, 'Томатний соус', 40, 500, 'ml'),
    (hid, 'Тісто для піци', 50, 1, 'pieces'),
    (hid, 'Свіжий базилік', 25, 1, 'pieces'),
    (hid, 'Рукола', 30, 1, 'pieces'),
    (hid, 'Кінза', 15, 1, 'pieces'),
    (hid, 'Кунжут', 5, 1, 'tbsp'),
    (hid, 'Кунжутна олія', 6, 1, 'tsp'),
    (hid, 'Сіль', 1, 1, 'pieces'),
    (hid, 'Перець', 1, 1, 'pieces'),
    (hid, 'Чорний перець', 1, 1, 'pieces'),
    (hid, 'Оцет', 2, 1, 'tbsp'),
    (hid, 'Бальзамічний оцет', 6, 1, 'tbsp');

end $$;
