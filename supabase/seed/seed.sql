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

  -- Clean slate for this house (ingredients cascade with their recipes).
  delete from public.shopping_list_items where house_id = hid;
  delete from public.stock_items where house_id = hid;
  delete from public.recipes where house_id = hid;

  ---------------------------------------------------------------------------
  -- Recipes + ingredients
  ---------------------------------------------------------------------------

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Пельмені',
    'Класичні пельмені зі сметаною та вершковим маслом.',
    E'1. Закип''ятіть підсолену воду й відваріть пельмені.\n2. Відкиньте на друшляк, заправте вершковим маслом.\n3. Подавайте зі сметаною, за смаком додайте оцту.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/11f8c3cb-31bf-40f3-b645-1550ae781a4f.jpg']
  )
  returning id into r_pelmeni;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_pelmeni, 'Пельмені', 500, 'г'),
    (r_pelmeni, 'Сметана', 200, 'г'),
    (r_pelmeni, 'Вершкове масло', 30, 'г'),
    (r_pelmeni, 'Сіль', 1, 'дрібка'),
    (r_pelmeni, 'Оцет', 1, 'ст. л.');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Оселедець із картопляним пюре та червоною цибулею',
    'Ситна класика: ніжне пюре, солоний оселедець і маринована червона цибуля.',
    E'1. Відваріть картоплю в підсоленій воді, зробіть пюре з молоком і маслом.\n2. Наріжте оселедець і червону цибулю, замаринуйте цибулю в оцті.\n3. Подавайте оселедець із пюре та цибулею.',
    3,
    array['56b10742-db56-490f-bda8-931a741575f8/cecc6c01-a26a-43bb-b72b-0d176d4f342e.jpg']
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

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Креветки з пивом',
    'Великі креветки до холодного пива — ідеально для вечірки.',
    E'1. Відваріть креветки в підсоленій воді, збризніть лаймом.\n2. Подавайте з соєвим соусом для вмочування.\n3. Запивайте холодним пивом, на десерт — шоколад.',
    4,
    array['56b10742-db56-490f-bda8-931a741575f8/b6a212a3-b398-4f8e-91a2-154431b11bb7.jpg']
  )
  returning id into r_shrimp;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_shrimp, 'Креветки', 2, 'кг'),
    (r_shrimp, 'Пиво «Корона»', 4, 'шт'),
    (r_shrimp, 'Лайм', 1, 'шт'),
    (r_shrimp, 'Соєвий соус', 50, 'мл'),
    (r_shrimp, 'Шоколад «Кіндер»', 1, 'шт');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Гречка з курячими ніжками в аерогрилі та помідором з бальзаміком',
    'Ситна вечеря: розсипчаста гречка, рум''яні ніжки з аерогриля та свіжі помідори з бальзаміком.',
    E'1. Відваріть гречку в підсоленій воді.\n2. Запечіть курячі ніжки в аерогрилі до рум''яної скоринки.\n3. Наріжте помідори, збризніть оливковою олією та бальзаміком, посоліть.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/bb17443b-7b24-4628-9ead-103557dd58a5.jpg']
  )
  returning id into r_grechka;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_grechka, 'Гречка', 200, 'г'),
    (r_grechka, 'Курячі ніжки', 4, 'шт'),
    (r_grechka, 'Помідори', 2, 'шт'),
    (r_grechka, 'Бальзамічний оцет', 2, 'ст. л.'),
    (r_grechka, 'Оливкова олія', 1, 'ст. л.'),
    (r_grechka, 'Сіль', 1, 'дрібка');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Деруни зі сметаною',
    'Хрусткі картопляні деруни, подані зі сметаною.',
    E'1. Натріть картоплю й цибулю, відіжміть зайву рідину.\n2. Змішайте з яйцем, борошном і сіллю.\n3. Обсмажте на олії до золотистої скоринки, подавайте зі сметаною.',
    3,
    array['56b10742-db56-490f-bda8-931a741575f8/b08fdec8-f813-45a7-8b32-b5efd580fdf8.jpg']
  )
  returning id into r_draniki;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_draniki, 'Картопля', 800, 'г'),
    (r_draniki, 'Цибуля', 1, 'шт'),
    (r_draniki, 'Яйце', 1, 'шт'),
    (r_draniki, 'Борошно', 3, 'ст. л.'),
    (r_draniki, 'Сіль', 1, 'дрібка'),
    (r_draniki, 'Олія', 50, 'мл'),
    (r_draniki, 'Сметана', 200, 'г');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Пюре з лососем',
    'Ніжне картопляне пюре із запеченим філе лосося.',
    E'1. Відваріть картоплю, зробіть пюре з молоком і маслом.\n2. Запечіть лосось із сіллю, перцем і лимоном.\n3. Подавайте лосось на пюре.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/c50d441b-b2ef-4e23-a8e5-8387588db221.jpg']
  )
  returning id into r_puree;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_puree, 'Картопля', 700, 'г'),
    (r_puree, 'Молоко', 150, 'мл'),
    (r_puree, 'Вершкове масло', 40, 'г'),
    (r_puree, 'Філе лосося', 300, 'г'),
    (r_puree, 'Лимон', 0.5, 'шт'),
    (r_puree, 'Сіль', 1, 'дрібка'),
    (r_puree, 'Перець', 1, 'дрібка');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Рис з яйцями, норі та соусом',
    'Швидка миска рису з яйцями, листами норі та соєвим соусом.',
    E'1. Відваріть рис.\n2. Приготуйте яєчню або відваріть яйця.\n3. Зберіть миску: рис, яйця, нарізані норі, полийте соусом.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/c88bd757-12e3-4cf4-8fca-386502c90f89.jpg']
  )
  returning id into r_rice;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_rice, 'Рис', 200, 'г'),
    (r_rice, 'Яйця', 2, 'шт'),
    (r_rice, 'Норі', 2, 'лист'),
    (r_rice, 'Соєвий соус', 3, 'ст. л.'),
    (r_rice, 'Кунжутна олія', 1, 'ч. л.');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Бутерброди з авокадо, лососем, крем-сиром, яйцем пашот і кунжутом',
    'Святкові тости з авокадо, слабосоленим лососем, крем-сиром і яйцем пашот.',
    E'1. Підсмажте хліб, намажте крем-сиром.\n2. Викладіть авокадо й лосось.\n3. Зверху — яйце пашот, посипте кунжутом і сіллю.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/d3b74a81-66e9-494d-96cf-634fc67762b8.jpg']
  )
  returning id into r_sandwich;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_sandwich, 'Хліб', 4, 'скибка'),
    (r_sandwich, 'Авокадо', 1, 'шт'),
    (r_sandwich, 'Слабосолений лосось', 150, 'г'),
    (r_sandwich, 'Крем-сир', 100, 'г'),
    (r_sandwich, 'Яйця', 2, 'шт'),
    (r_sandwich, 'Кунжут', 1, 'ст. л.'),
    (r_sandwich, 'Сіль', 1, 'дрібка');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Піца Маргарита',
    'Класична піца з томатним соусом, моцарелою та свіжим базиліком.',
    E'1. Розкачайте тісто, змастіть томатним соусом.\n2. Розкладіть моцарелу.\n3. Запікайте до готовності, прикрасьте базиліком і оливковою олією.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/97a3020c-c2c7-4c7e-9549-01927d4abddf.jpg']
  )
  returning id into r_pizza;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_pizza, 'Тісто для піци', 1, 'шт'),
    (r_pizza, 'Томатний соус', 150, 'мл'),
    (r_pizza, 'Моцарела', 200, 'г'),
    (r_pizza, 'Свіжий базилік', 1, 'пучок'),
    (r_pizza, 'Оливкова олія', 1, 'ст. л.');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Паста карбонара',
    'Кремова карбонара з гуанчіале, яйцями та пармезаном.',
    E'1. Відваріть спагеті al dente.\n2. Обсмажте гуанчіале, змішайте яйця з пармезаном.\n3. Поєднайте пасту з яєчною сумішшю та беконом, поперчіть.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/7ae84804-581d-4a44-8bf8-62f3a45b93d5.jpg']
  )
  returning id into r_carbonara;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_carbonara, 'Спагеті', 200, 'г'),
    (r_carbonara, 'Гуанчіале', 120, 'г'),
    (r_carbonara, 'Яйця', 2, 'шт'),
    (r_carbonara, 'Пармезан', 60, 'г'),
    (r_carbonara, 'Чорний перець', 1, 'дрібка'),
    (r_carbonara, 'Сіль', 1, 'дрібка');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Тако з креветками та пивом «Корона»',
    'Тако з обсмаженими креветками, свіжими овочами та холодним пивом.',
    E'1. Обсмажте креветки зі спеціями та лаймом.\n2. Прогрійте тортильї, наповніть креветками та овочами.\n3. Подавайте з пивом «Корона».',
    3,
    array['56b10742-db56-490f-bda8-931a741575f8/7865a5e7-81c4-46d6-a7f4-03366df42df2.jpg']
  )
  returning id into r_tacos;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_tacos, 'Креветки', 500, 'г'),
    (r_tacos, 'Тортильї', 6, 'шт'),
    (r_tacos, 'Лайм', 1, 'шт'),
    (r_tacos, 'Червона цибуля', 1, 'шт'),
    (r_tacos, 'Кінза', 1, 'пучок'),
    (r_tacos, 'Пиво «Корона»', 2, 'шт');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Курячі серця з картопляним пюре',
    'Тушковані курячі серця з цибулею у сметанному соусі, подані з картопляним пюре.',
    E'1. Обсмажте курячі серця з цибулею.\n2. Додайте сметану та спеції, тушкуйте до м''якості.\n3. Подавайте з картопляним пюре.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/b78dcbc3-aa55-4efb-ab99-2b9f76693472.jpg']
  )
  returning id into r_hearts;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_hearts, 'Курячі серця', 500, 'г'),
    (r_hearts, 'Цибуля', 1, 'шт'),
    (r_hearts, 'Сметана', 150, 'г'),
    (r_hearts, 'Олія', 2, 'ст. л.'),
    (r_hearts, 'Сіль', 1, 'дрібка'),
    (r_hearts, 'Перець', 1, 'дрібка');

  insert into public.recipes (house_id, title, description, instructions, servings, image_paths)
  values (
    hid,
    'Печені кролячі ніжки із салатом із томатів, руколи, авокадо та моцарели',
    'Запечені кролячі ніжки з легким салатом із томатів, руколи, авокадо та моцарели.',
    E'1. Запечіть кролячі ніжки з часником і травами.\n2. Наріжте томати, авокадо та моцарелу, додайте руколу.\n3. Заправте салат оливковою олією, подавайте з ніжками.',
    2,
    array['56b10742-db56-490f-bda8-931a741575f8/e88e8114-6d9a-4086-8652-2e90c2d90011.jpg']
  )
  returning id into r_rabbit;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_rabbit, 'Кролячі ніжки', 2, 'шт'),
    (r_rabbit, 'Часник', 3, 'зубчик'),
    (r_rabbit, 'Томати', 2, 'шт'),
    (r_rabbit, 'Рукола', 1, 'пучок'),
    (r_rabbit, 'Авокадо', 1, 'шт'),
    (r_rabbit, 'Моцарела', 125, 'г'),
    (r_rabbit, 'Оливкова олія', 2, 'ст. л.'),
    (r_rabbit, 'Сіль', 1, 'дрібка');

  ---------------------------------------------------------------------------
  -- Pantry stock (some overlap with recipes so the shopping list is useful)
  ---------------------------------------------------------------------------

  insert into public.stock_items (house_id, name, quantity, unit) values
    (hid, 'Olive oil', 1, 'bottle'),
    (hid, 'Onion', 3, 'piece'),
    (hid, 'Garlic', 1, 'pack'),
    (hid, 'Rice', 1000, 'g'),
    (hid, 'Flour', 500, 'g'),
    (hid, 'Egg', 6, 'piece'),
    (hid, 'Milk', 1000, 'ml');

  ---------------------------------------------------------------------------
  -- A starter shopping list
  ---------------------------------------------------------------------------

  insert into public.shopping_list_items (house_id, name, quantity, unit, checked) values
    (hid, 'Canned tomatoes', 800, 'g', false),
    (hid, 'Fresh basil', 1, 'pack', false),
    (hid, 'Chicken breast', 500, 'g', false),
    (hid, 'Bell pepper', 2, 'piece', false);

end $$;
