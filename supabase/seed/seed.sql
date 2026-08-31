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

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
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

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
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

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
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

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Гречка с куриными ножками в аэрогриле и помидоркой с бальзамиком',
    'Сытный ужин: рассыпчатая гречка, румяные ножки из аэрогриля и свежие помидоры с бальзамиком.',
    E'1. Отварите гречку в подсоленной воде.\n2. Запеките куриные ножки в аэрогриле до румяной корочки.\n3. Нарежьте помидоры, сбрызните оливковым маслом и бальзамиком, посолите.',
    2
  )
  returning id into r_grechka;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_grechka, 'Гречка', 200, 'г'),
    (r_grechka, 'Куриные ножки', 4, 'шт'),
    (r_grechka, 'Помидоры', 2, 'шт'),
    (r_grechka, 'Бальзамический уксус', 2, 'ст. л.'),
    (r_grechka, 'Оливковое масло', 1, 'ст. л.'),
    (r_grechka, 'Соль', 1, 'щепотка');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Драники со сметаной',
    'Хрустящие картофельные драники, поданные со сметаной.',
    E'1. Натрите картофель и лук, отожмите лишнюю жидкость.\n2. Смешайте с яйцом, мукой и солью.\n3. Обжарьте на масле до золотистой корочки, подавайте со сметаной.',
    3
  )
  returning id into r_draniki;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_draniki, 'Картофель', 800, 'г'),
    (r_draniki, 'Лук', 1, 'шт'),
    (r_draniki, 'Яйцо', 1, 'шт'),
    (r_draniki, 'Мука', 3, 'ст. л.'),
    (r_draniki, 'Соль', 1, 'щепотка'),
    (r_draniki, 'Растительное масло', 50, 'мл'),
    (r_draniki, 'Сметана', 200, 'г');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Пюрешка с лососем',
    'Нежное картофельное пюре с запеченным филе лосося.',
    E'1. Отварите картофель, сделайте пюре с молоком и маслом.\n2. Запеките лосось с солью, перцем и лимоном.\n3. Подавайте лосось на пюре.',
    2
  )
  returning id into r_puree;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_puree, 'Картофель', 700, 'г'),
    (r_puree, 'Молоко', 150, 'мл'),
    (r_puree, 'Сливочное масло', 40, 'г'),
    (r_puree, 'Филе лосося', 300, 'г'),
    (r_puree, 'Лимон', 0.5, 'шт'),
    (r_puree, 'Соль', 1, 'щепотка'),
    (r_puree, 'Перец', 1, 'щепотка');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Рис с яйцами, нори и соусом',
    'Быстрая миска риса с яйцами, листами нори и соевым соусом.',
    E'1. Отварите рис.\n2. Приготовьте яичницу или отварите яйца.\n3. Соберите миску: рис, яйца, нарезанные нори, полейте соусом.',
    2
  )
  returning id into r_rice;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_rice, 'Рис', 200, 'г'),
    (r_rice, 'Яйца', 2, 'шт'),
    (r_rice, 'Нори', 2, 'лист'),
    (r_rice, 'Соевый соус', 3, 'ст. л.'),
    (r_rice, 'Кунжутное масло', 1, 'ч. л.');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Бутерброды с авокадо, лососем, крем-сыром, яйцом пашот и кунжутом',
    'Праздничные тосты с авокадо, слабосоленым лососем, крем-сыром и яйцом пашот.',
    E'1. Поджарьте хлеб, намажьте крем-сыром.\n2. Выложите авокадо и лосось.\n3. Сверху — яйцо пашот, посыпьте кунжутом и солью.',
    2
  )
  returning id into r_sandwich;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_sandwich, 'Хлеб', 4, 'ломтик'),
    (r_sandwich, 'Авокадо', 1, 'шт'),
    (r_sandwich, 'Слабосоленый лосось', 150, 'г'),
    (r_sandwich, 'Крем-сыр', 100, 'г'),
    (r_sandwich, 'Яйца', 2, 'шт'),
    (r_sandwich, 'Кунжут', 1, 'ст. л.'),
    (r_sandwich, 'Соль', 1, 'щепотка');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Пицца Маргарита',
    'Классическая пицца с томатным соусом, моцареллой и свежим базиликом.',
    E'1. Раскатайте тесто, смажьте томатным соусом.\n2. Разложите моцареллу.\n3. Запекайте до готовности, украсьте базиликом и оливковым маслом.',
    2
  )
  returning id into r_pizza;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_pizza, 'Тесто для пиццы', 1, 'шт'),
    (r_pizza, 'Томатный соус', 150, 'мл'),
    (r_pizza, 'Моцарелла', 200, 'г'),
    (r_pizza, 'Свежий базилик', 1, 'пучок'),
    (r_pizza, 'Оливковое масло', 1, 'ст. л.');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Паста карбонара',
    'Кремовая карбонара с гуанчиале, яйцами и пармезаном.',
    E'1. Отварите спагетти al dente.\n2. Обжарьте гуанчиале, смешайте яйца с пармезаном.\n3. Соедините пасту с яичной смесью и беконом, поперчите.',
    2
  )
  returning id into r_carbonara;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_carbonara, 'Спагетти', 200, 'г'),
    (r_carbonara, 'Гуанчиале', 120, 'г'),
    (r_carbonara, 'Яйца', 2, 'шт'),
    (r_carbonara, 'Пармезан', 60, 'г'),
    (r_carbonara, 'Черный перец', 1, 'щепотка'),
    (r_carbonara, 'Соль', 1, 'щепотка');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Тако с креветками и пивом «Корона»',
    'Тако с обжаренными креветками, свежими овощами и холодным пивом.',
    E'1. Обжарьте креветки со специями и лаймом.\n2. Прогрейте тортильи, наполните креветками и овощами.\n3. Подавайте с пивом «Корона».',
    3
  )
  returning id into r_tacos;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_tacos, 'Креветки', 500, 'г'),
    (r_tacos, 'Тортильи', 6, 'шт'),
    (r_tacos, 'Лайм', 1, 'шт'),
    (r_tacos, 'Красный лук', 1, 'шт'),
    (r_tacos, 'Кинза', 1, 'пучок'),
    (r_tacos, 'Пиво «Корона»', 2, 'шт');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Куриные сердца с чем-то',
    'Тушеные куриные сердца с луком в сметанном соусе.',
    E'1. Обжарьте куриные сердца с луком.\n2. Добавьте сметану и специи, тушите до мягкости.\n3. Подавайте с гарниром на выбор.',
    2
  )
  returning id into r_hearts;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_hearts, 'Куриные сердца', 500, 'г'),
    (r_hearts, 'Лук', 1, 'шт'),
    (r_hearts, 'Сметана', 150, 'г'),
    (r_hearts, 'Растительное масло', 2, 'ст. л.'),
    (r_hearts, 'Соль', 1, 'щепотка'),
    (r_hearts, 'Перец', 1, 'щепотка');

  insert into public.recipes (house_id, title, description, instructions, servings)
  values (
    hid,
    'Печеные кроличьи ножки с салатом из томатов, руколы, авокадо и моцареллы',
    'Запеченные кроличьи ножки с легким салатом из томатов, руколы, авокадо и моцареллы.',
    E'1. Запеките кроличьи ножки с чесноком и травами.\n2. Нарежьте томаты, авокадо и моцареллу, добавьте руколу.\n3. Заправьте салат оливковым маслом, подавайте с ножками.',
    2
  )
  returning id into r_rabbit;

  insert into public.ingredients (recipe_id, name, quantity, unit) values
    (r_rabbit, 'Кроличьи ножки', 2, 'шт'),
    (r_rabbit, 'Чеснок', 3, 'зубчик'),
    (r_rabbit, 'Томаты', 2, 'шт'),
    (r_rabbit, 'Рукола', 1, 'пучок'),
    (r_rabbit, 'Авокадо', 1, 'шт'),
    (r_rabbit, 'Моцарелла', 125, 'г'),
    (r_rabbit, 'Оливковое масло', 2, 'ст. л.'),
    (r_rabbit, 'Соль', 1, 'щепотка');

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
