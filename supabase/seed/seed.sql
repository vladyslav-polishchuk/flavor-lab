-- Flavor Lab - sample seed data
-- --------------------------------------------------------------------------
-- Data now belongs to a "house" (shared kitchen) rather than a single user.
-- Every auth user automatically gets a personal house on sign-up (see the
-- on_auth_user_created trigger in the migration), so this seed simply looks up
-- that house and fills it with samples. So:
--   1. Start the app and sign in once (Google or email + password) to create your user + house.
--   2. Set the email below to that address (or leave it blank to use the
--      first/oldest user in the project).
--   3. Run this file in the Supabase SQL editor.
--
-- Re-running is safe: it clears this house's existing recipes / pantry /
-- shopping list / meal plan first, then re-inserts the samples.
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
  r_blini uuid;
  r_puree uuid;
  r_rice uuid;
  r_mayak uuid;
  r_sandwich uuid;
  r_pizza uuid;
  r_carbonara uuid;
  r_tacos uuid;
  r_hearts uuid;
  r_rabbit uuid;
  r_chilli uuid;
  r_caprese uuid;
  r_kebab uuid;
  r_restaurant uuid;
  r_eggs_bacon uuid;
  r_tvorog uuid;
  r_oats uuid;
  wk date;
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
  -- Who usually eats: lunch alone on weekdays, everything else for two.
  update public.houses
  set meal_portions = '{"weekday": {"breakfast": 2, "lunch": 1, "dinner": 2}, "weekend": {"breakfast": 2, "lunch": 2, "dinner": 2}}'
  where id = hid;

  -- Clean slate for this house. Deleting recipes cascades to their lines;
  -- deleting catalog ingredients cascades to recipe lines and shopping list
  -- items that reference them. Stock and price now live on `ingredients`, so
  -- clearing the catalog clears those too.
  delete from public.meal_plan_entries where house_id = hid;
  delete from public.recipes where house_id = hid;
  delete from public.ingredients where house_id = hid;

  ---------------------------------------------------------------------------
  -- Recipes + ingredients
  --
  -- Each ingredient uses the same unit in every recipe (salt/pepper/spices in
  -- tsp, vinegars and olive oil in tbsp, other liquids in ml, solids in g,
  -- countable items in pieces) so shopping-list totals add up into one line
  -- and every line can be priced against the catalog price below.
  -- Garlic is counted in cloves, bread in slices.
  ---------------------------------------------------------------------------
  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Пельмені',
    'Класичні пельмені з вершковим маслом, сметаною та чорним перцем.',
    E'1. Закип''ятіть у великій каструлі 2,5 л води й посоліть.\n2. Опустіть заморожені пельмені й одразу обережно перемішайте, щоб не прилипли до дна.\n3. Коли пельмені спливуть, варіть ще 5–7 хв (або як вказано на упаковці).\n4. Вийміть шумівкою в миску, одразу додайте вершкове масло й перемішайте.\n5. Подавайте зі сметаною та чорним перцем; за смаком збризніть оцтом.',
    2,
    20,
    array['56b10742-db56-490f-bda8-931a741575f8/11f8c3cb-31bf-40f3-b645-1550ae781a4f.jpg']
  )
  returning id into r_pelmeni;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_pelmeni, public.seed_ingredient(hid, 'Пельмені'), 600, 'g'),
    (r_pelmeni, public.seed_ingredient(hid, 'Сметана'), 150, 'g'),
    (r_pelmeni, public.seed_ingredient(hid, 'Вершкове масло'), 20, 'g'),
    (r_pelmeni, public.seed_ingredient(hid, 'Сіль'), 2, 'tsp'),
    (r_pelmeni, public.seed_ingredient(hid, 'Чорний перець'), 0.25, 'tsp'),
    (r_pelmeni, public.seed_ingredient(hid, 'Оцет'), 1, 'tbsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Оселедець із картопляним пюре',
    'Ситна класика: ніжне пюре, солоний оселедець і маринована червона цибуля.',
    E'1. Почистіть картоплю, наріжте великими шматками, залийте холодною водою, посоліть і варіть 20–25 хв до м''якості.\n2. Тим часом наріжте червону цибулю тонкими півкільцями й залийте сумішшю 2 ст. л. оцту, 1 ч. л. цукру та 50 мл теплої води; маринуйте 15 хв.\n3. Оселедець випатрайте, зніміть шкіру, відокремте філе від хребта, виберіть великі кісточки й наріжте шматочками.\n4. Злийте воду з картоплі, додайте масло й гаряче молоко, розімніть у пюре.\n5. Подавайте пюре з оселедцем і віджатою цибулею, збризніть олією.',
    2,
    40,
    array['56b10742-db56-490f-bda8-931a741575f8/cecc6c01-a26a-43bb-b72b-0d176d4f342e.jpg']
  )
  returning id into r_herring;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_herring, public.seed_ingredient(hid, 'Оселедець'), 1, 'pieces'),
    (r_herring, public.seed_ingredient(hid, 'Картопля'), 800, 'g'),
    (r_herring, public.seed_ingredient(hid, 'Молоко'), 150, 'ml'),
    (r_herring, public.seed_ingredient(hid, 'Вершкове масло'), 40, 'g'),
    (r_herring, public.seed_ingredient(hid, 'Червона цибуля'), 1, 'pieces'),
    (r_herring, public.seed_ingredient(hid, 'Оцет'), 2, 'tbsp'),
    (r_herring, public.seed_ingredient(hid, 'Цукор'), 1, 'tsp'),
    (r_herring, public.seed_ingredient(hid, 'Олія'), 15, 'ml'),
    (r_herring, public.seed_ingredient(hid, 'Сіль'), 2, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Креветки з пивом «Корона»',
    'Великі варені креветки з лаймом і соєвим соусом до холодної «Корони» — ідеально для перегляду кіно.',
    E'1. Розморозьте креветки: 3 хв під теплою проточною водою.\n2. Закип''ятіть 2 л води — солити не потрібно.\n3. Опустіть креветки в окріп і варіть 2 хв.\n4. Відкиньте на друшляк і збризніть соком лайма.\n5. Подавайте із соєвим соусом для вмочування та холодною «Короною»; на десерт — «Кіндер».',
    2,
    15,
    array['56b10742-db56-490f-bda8-931a741575f8/b6a212a3-b398-4f8e-91a2-154431b11bb7.jpg']
  )
  returning id into r_shrimp;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_shrimp, public.seed_ingredient(hid, 'Креветки'), 1600, 'g'),
    (r_shrimp, public.seed_ingredient(hid, 'Лайм'), 1, 'pieces'),
    (r_shrimp, public.seed_ingredient(hid, 'Соєвий соус'), 75, 'ml'),
    (r_shrimp, public.seed_ingredient(hid, 'Пиво «Корона»'), 4, 'pieces'),
    (r_shrimp, public.seed_ingredient(hid, 'Шоколад «Кіндер»'), 1, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Курячі ніжки з гарніром',
    'Ситна вечеря: розсипчаста гречка, рум''яні ніжки з аерогриля та свіжі помідори з бальзаміком.',
    E'1. Обсушіть ніжки паперовим рушником, натріть олією, 1 ч. л. солі, перцем і паприкою; залиште на 15 хв.\n2. Готуйте в аерогрилі при 200 °C 25 хв, перевернувши на середині, до золотистої скоринки (біля кістки м''ясо має бути без рожевого соку).\n3. Тим часом промийте гречку, залийте 320 мл окропу, посоліть і варіть під кришкою на слабкому вогні 15–18 хв; додайте масло й дайте постояти 5 хв.\n4. Наріжте помідори часточками, збризніть оливковою олією та бальзаміком, посоліть.\n5. Подавайте ніжки з гречкою та помідорами.',
    2,
    45,
    array['56b10742-db56-490f-bda8-931a741575f8/bb17443b-7b24-4628-9ead-103557dd58a5.jpg']
  )
  returning id into r_grechka;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_grechka, public.seed_ingredient(hid, 'Курячі ніжки'), 4, 'pieces'),
    (r_grechka, public.seed_ingredient(hid, 'Гречка'), 160, 'g'),
    (r_grechka, public.seed_ingredient(hid, 'Вершкове масло'), 10, 'g'),
    (r_grechka, public.seed_ingredient(hid, 'Томати'), 2, 'pieces'),
    (r_grechka, public.seed_ingredient(hid, 'Бальзамічний оцет'), 1, 'tbsp'),
    (r_grechka, public.seed_ingredient(hid, 'Оливкова олія'), 1, 'tbsp'),
    (r_grechka, public.seed_ingredient(hid, 'Олія'), 15, 'ml'),
    (r_grechka, public.seed_ingredient(hid, 'Копчена паприка'), 1, 'tsp'),
    (r_grechka, public.seed_ingredient(hid, 'Чорний перець'), 0.5, 'tsp'),
    (r_grechka, public.seed_ingredient(hid, 'Сіль'), 2, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Деруни зі сметаною',
    'Хрусткі картопляні деруни, подані зі сметаною.',
    E'1. Почистіть картоплю й цибулю й натріть на дрібній тертці, чергуючи їх (цибуля не дає картоплі потемніти).\n2. Відкиньте масу на сито й добре відіжміть рідину.\n3. Додайте яйце, борошно, сіль і перець, перемішайте.\n4. Розігрійте олію на сковороді, викладайте масу столовою ложкою, розплющуючи в тонкі деруни, і смажте на середньому вогні по 3–4 хв з кожного боку до золотистої скоринки.\n5. Викладіть на паперовий рушник і подавайте гарячими зі сметаною.',
    3,
    40,
    array['56b10742-db56-490f-bda8-931a741575f8/b08fdec8-f813-45a7-8b32-b5efd580fdf8.jpg']
  )
  returning id into r_draniki;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_draniki, public.seed_ingredient(hid, 'Картопля'), 800, 'g'),
    (r_draniki, public.seed_ingredient(hid, 'Цибуля'), 1, 'pieces'),
    (r_draniki, public.seed_ingredient(hid, 'Яйця'), 1, 'pieces'),
    (r_draniki, public.seed_ingredient(hid, 'Борошно'), 60, 'g'),
    (r_draniki, public.seed_ingredient(hid, 'Сіль'), 1, 'tsp'),
    (r_draniki, public.seed_ingredient(hid, 'Чорний перець'), 0.25, 'tsp'),
    (r_draniki, public.seed_ingredient(hid, 'Олія'), 80, 'ml'),
    (r_draniki, public.seed_ingredient(hid, 'Сметана'), 200, 'g');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Млинці з м''ясом',
    'Тонкі млинці з начинкою з яловичого фаршу й цибулі, підсмажені на вершковому маслі. Подаються зі сметаною.',
    E'1. Тісто: збийте яйця з цукром і ½ ч. л. солі, влийте половину молока й поступово всипте борошно, вимішуючи без грудочок. Додайте решту молока й 2 ст. л. олії; дайте тісту постояти 15 хв.\n2. Начинка: дрібно наріжте цибулю й обсмажте на 1 ст. л. олії 5 хв до м''якості. Додайте фарш, 1 ч. л. солі й перець і смажте 10–12 хв, розбиваючи грудочки, до готовності. Для ніжнішої начинки подрібніть її блендером.\n3. Розігрійте сковороду, змастіть олією й спечіть тонкі млинці, по 1 хв з кожного боку (вийде близько 12 шт.).\n4. На кожен млинець викладіть 1–2 ст. л. начинки й загорніть конвертиком.\n5. Обсмажте конвертики на вершковому маслі по 2 хв з кожного боку до золотистої скоринки. Подавайте гарячими зі сметаною.',
    6,
    60,
    array['56b10742-db56-490f-bda8-931a741575f8/4d0c2db3-d0f8-49e2-94cb-f562dd7f8d6a.jpg']
  )
  returning id into r_blini;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_blini, public.seed_ingredient(hid, 'Молоко'), 500, 'ml'),
    (r_blini, public.seed_ingredient(hid, 'Яйця'), 3, 'pieces'),
    (r_blini, public.seed_ingredient(hid, 'Борошно'), 200, 'g'),
    (r_blini, public.seed_ingredient(hid, 'Цукор'), 2, 'tsp'),
    (r_blini, public.seed_ingredient(hid, 'Олія'), 50, 'ml'),
    (r_blini, public.seed_ingredient(hid, 'Яловичий фарш'), 500, 'g'),
    (r_blini, public.seed_ingredient(hid, 'Цибуля'), 2, 'pieces'),
    (r_blini, public.seed_ingredient(hid, 'Сіль'), 1.5, 'tsp'),
    (r_blini, public.seed_ingredient(hid, 'Чорний перець'), 0.25, 'tsp'),
    (r_blini, public.seed_ingredient(hid, 'Вершкове масло'), 30, 'g'),
    (r_blini, public.seed_ingredient(hid, 'Сметана'), 200, 'g');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Пюре з лососем',
    'Ніжне картопляне пюре із запеченим філе лосося та лимоном.',
    E'1. Почистіть картоплю, наріжте й варіть у підсоленій воді 20–25 хв до м''якості.\n2. Розігрійте духовку до 200 °C. Лосось обсушіть, змастіть оливковою олією, посоліть, поперчіть і збризніть соком половини лимона.\n3. Запікайте шкірою донизу 12–15 хв, доки риба не почне розшаровуватися.\n4. Злийте воду з картоплі, додайте масло й гаряче молоко, розімніть у пюре.\n5. Подавайте лосось на пюре з часточками другої половини лимона.',
    2,
    35,
    array['56b10742-db56-490f-bda8-931a741575f8/c50d441b-b2ef-4e23-a8e5-8387588db221.jpg']
  )
  returning id into r_puree;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_puree, public.seed_ingredient(hid, 'Філе лосося'), 300, 'g'),
    (r_puree, public.seed_ingredient(hid, 'Картопля'), 800, 'g'),
    (r_puree, public.seed_ingredient(hid, 'Молоко'), 150, 'ml'),
    (r_puree, public.seed_ingredient(hid, 'Вершкове масло'), 40, 'g'),
    (r_puree, public.seed_ingredient(hid, 'Лимон'), 1, 'pieces'),
    (r_puree, public.seed_ingredient(hid, 'Оливкова олія'), 1, 'tbsp'),
    (r_puree, public.seed_ingredient(hid, 'Сіль'), 2, 'tsp'),
    (r_puree, public.seed_ingredient(hid, 'Чорний перець'), 0.25, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Рис з яйцями, норі та соусом',
    'Швидка миска рису зі смаженими яйцями, норі, зеленою цибулею та соєво-кунжутним соусом.',
    E'1. Промийте рис до прозорої води. Залийте 300 мл холодної води, доведіть до кипіння, накрийте кришкою й варіть на мінімальному вогні 12 хв; зніміть з вогню й дайте настоятися 10 хв.\n2. Посмажте яйця на олії, щоб жовтки лишилися рідкими.\n3. Змішайте соєвий соус із кунжутною олією.\n4. Розкладіть рис по мисках, зверху — яйця, нарізані смужками норі й зелена цибуля.\n5. Полийте соусом і посипте кунжутом.',
    2,
    25,
    array['56b10742-db56-490f-bda8-931a741575f8/c88bd757-12e3-4cf4-8fca-386502c90f89.jpg']
  )
  returning id into r_rice;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_rice, public.seed_ingredient(hid, 'Рис'), 200, 'g'),
    (r_rice, public.seed_ingredient(hid, 'Яйця'), 4, 'pieces'),
    (r_rice, public.seed_ingredient(hid, 'Норі'), 2, 'pieces'),
    (r_rice, public.seed_ingredient(hid, 'Зелена цибуля'), 1, 'pieces'),
    (r_rice, public.seed_ingredient(hid, 'Соєвий соус'), 45, 'ml'),
    (r_rice, public.seed_ingredient(hid, 'Кунжутна олія'), 1, 'tsp'),
    (r_rice, public.seed_ingredient(hid, 'Кунжут'), 1, 'tsp'),
    (r_rice, public.seed_ingredient(hid, 'Олія'), 15, 'ml');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Мариновані яйця по-азійськи',
    'Яйця з рідким жовтком у соєво-часниковому маринаді з зеленою цибулею, чилі й кунжутом, як корейські «маяк кьеран». Маринуйте щонайменше 4 год, а краще всю ніч.',
    E'1. Доведіть воду в каструлі до кипіння, обережно опустіть яйця кімнатної температури й варіть 6,5 хв для рідкого жовтка (7,5 хв для кремового).\n2. Одразу перекладіть яйця в крижану воду на 5 хв, потім обережно очистіть.\n3. Маринад: змішайте соєвий соус, 100 мл води, цукор, оцет і кунжутну олію й розмішайте, доки цукор не розчиниться.\n4. Подрібніть часник, дрібно наріжте зелену цибулю й перець чилі та додайте в маринад разом із кунжутом.\n5. Складіть яйця в невелику банку чи контейнер і залийте маринадом, щоб вони були повністю покриті (зверху можна накрити паперовим рушником).\n6. Маринуйте в холодильнику щонайменше 4 год, а краще всю ніч. Зберігаються до 4 днів.\n7. Подавайте з гарячим рисом, полийте ложкою маринаду із зеленню.',
    3,
    20,
    array['56b10742-db56-490f-bda8-931a741575f8/72a24370-af9a-4a1d-a3cc-c869c99b8008.jpg']
  )
  returning id into r_mayak;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_mayak, public.seed_ingredient(hid, 'Яйця'), 6, 'pieces'),
    (r_mayak, public.seed_ingredient(hid, 'Соєвий соус'), 100, 'ml'),
    (r_mayak, public.seed_ingredient(hid, 'Цукор'), 4, 'tsp'),
    (r_mayak, public.seed_ingredient(hid, 'Оцет'), 1, 'tbsp'),
    (r_mayak, public.seed_ingredient(hid, 'Кунжутна олія'), 1, 'tsp'),
    (r_mayak, public.seed_ingredient(hid, 'Часник'), 3, 'pieces'),
    (r_mayak, public.seed_ingredient(hid, 'Зелена цибуля'), 1, 'pieces'),
    (r_mayak, public.seed_ingredient(hid, 'Перець чилі'), 1, 'pieces'),
    (r_mayak, public.seed_ingredient(hid, 'Кунжут'), 2, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Бутерброди з авокадо, лососем, крем-сиром, яйцем пашот і кунжутом',
    'Святкові тости з авокадо, слабосоленим лососем, крем-сиром і яйцем пашот.',
    E'1. Підсмажте 4 скибки хліба в тостері або на сухій сковороді.\n2. Розімніть авокадо виделкою з дрібкою солі й перцю.\n3. Пашот: доведіть воду в каструлі до ледь помітного кипіння, додайте оцет, зробіть ложкою вирву й обережно вилийте в неї яйце з піали. Варіть 3 хв, вийміть шумівкою. Повторіть з рештою яєць.\n4. Намажте тости крем-сиром, потім авокадо, викладіть лосось.\n5. Зверху покладіть яйце пашот, посипте кунжутом і подавайте одразу.',
    2,
    20,
    array['56b10742-db56-490f-bda8-931a741575f8/d3b74a81-66e9-494d-96cf-634fc67762b8.jpg']
  )
  returning id into r_sandwich;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_sandwich, public.seed_ingredient(hid, 'Хліб'), 4, 'pieces'),
    (r_sandwich, public.seed_ingredient(hid, 'Авокадо'), 2, 'pieces'),
    (r_sandwich, public.seed_ingredient(hid, 'Слабосолений лосось'), 100, 'g'),
    (r_sandwich, public.seed_ingredient(hid, 'Крем-сир'), 80, 'g'),
    (r_sandwich, public.seed_ingredient(hid, 'Яйця'), 4, 'pieces'),
    (r_sandwich, public.seed_ingredient(hid, 'Оцет'), 1, 'tbsp'),
    (r_sandwich, public.seed_ingredient(hid, 'Кунжут'), 1, 'tsp'),
    (r_sandwich, public.seed_ingredient(hid, 'Сіль'), 0.5, 'tsp'),
    (r_sandwich, public.seed_ingredient(hid, 'Чорний перець'), 0.25, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Піца Маргарита',
    'Класична піца з томатним соусом, моцарелою та свіжим базиліком.',
    E'1. Дістаньте тісто з холодильника за 30 хв до готування. Розігрійте духовку на максимум (250–275 °C) разом із деком.\n2. Змішайте томатну пасту із сіллю та 1 ст. л. оливкової олії. Моцарелу порвіть руками й обсушіть паперовим рушником.\n3. На підсипаній борошном поверхні розтягніть тісто руками в коло ~30 см і перекладіть на пергамент.\n4. Розподіліть соус, лишаючи бортик 1–2 см, і викладіть моцарелу.\n5. Випікайте на гарячому деку 8–12 хв, доки бортик не підрум''яниться. Додайте листя базиліку й збризніть рештою олії.',
    2,
    30,
    array['56b10742-db56-490f-bda8-931a741575f8/97a3020c-c2c7-4c7e-9549-01927d4abddf.jpg']
  )
  returning id into r_pizza;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_pizza, public.seed_ingredient(hid, 'Тісто для піци'), 1, 'pieces'),
    (r_pizza, public.seed_ingredient(hid, 'Томатна паста'), 120, 'g'),
    (r_pizza, public.seed_ingredient(hid, 'Моцарела'), 250, 'g'),
    (r_pizza, public.seed_ingredient(hid, 'Свіжий базилік'), 1, 'pieces'),
    (r_pizza, public.seed_ingredient(hid, 'Оливкова олія'), 2, 'tbsp'),
    (r_pizza, public.seed_ingredient(hid, 'Борошно'), 20, 'g'),
    (r_pizza, public.seed_ingredient(hid, 'Сіль'), 0.5, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Паста карбонара',
    'Римська карбонара без вершків: гуанчіале, яйця, пармезан і чорний перець.',
    E'1. Наріжте гуанчіале брусочками ~1 см, сир натріть на дрібній тертці.\n2. Змішайте 2 яйця й 4 жовтки з тертим сиром і щедро поперчіть — має вийти густа паста.\n3. Відваріть спагеті в підсоленій воді на 1 хв менше, ніж вказано на упаковці; збережіть склянку води від пасти.\n4. Тим часом обсмажте гуанчіале на сухій сковороді на середньому вогні 6–8 хв до хрусткості й вимкніть вогонь.\n5. Перекладіть спагеті до гуанчіале, перемішайте й зачекайте 1 хв. Додайте яєчну суміш і 3–4 ст. л. води від пасти та швидко перемішуйте до кремового соусу (яйця не повинні звернутися). Подавайте одразу, посипавши сиром і перцем.',
    4,
    25,
    array['56b10742-db56-490f-bda8-931a741575f8/7ae84804-581d-4a44-8bf8-62f3a45b93d5.jpg']
  )
  returning id into r_carbonara;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_carbonara, public.seed_ingredient(hid, 'Спагеті'), 400, 'g'),
    (r_carbonara, public.seed_ingredient(hid, 'Гуанчіале'), 240, 'g'),
    (r_carbonara, public.seed_ingredient(hid, 'Яйця'), 6, 'pieces'),
    (r_carbonara, public.seed_ingredient(hid, 'Пармезан'), 120, 'g'),
    (r_carbonara, public.seed_ingredient(hid, 'Чорний перець'), 2, 'tsp'),
    (r_carbonara, public.seed_ingredient(hid, 'Сіль'), 6, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Тако з креветками та пивом «Корона»',
    'Тако з обсмаженими креветками, авокадо, піко де гальо та лаймовою сметаною — до холодного пива.',
    E'1. Піко де гальо: дрібно наріжте томати, половину червоної цибулі й половину кінзи, заправте соком 1 лайма та дрібкою солі.\n2. Креветки розморозьте, очистіть від панцира, обсушіть і змішайте з подрібненим часником, паприкою, сіллю та олією.\n3. Обсмажте креветки на сильно розігрітій сковороді по 1–1,5 хв з кожного боку до рожевого кольору.\n4. Прогрійте тортильї на сухій сковороді по 20–30 с з кожного боку. Авокадо наріжте скибочками; сметану змішайте із соком половини другого лайма й дрібкою солі.\n5. Зберіть тако: сметанний соус, креветки, авокадо, піко де гальо, решта цибулі й кінзи. Подавайте з часточками лайма й холодною «Короною».',
    3,
    30,
    array['56b10742-db56-490f-bda8-931a741575f8/7865a5e7-81c4-46d6-a7f4-03366df42df2.jpg']
  )
  returning id into r_tacos;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_tacos, public.seed_ingredient(hid, 'Креветки'), 600, 'g'),
    (r_tacos, public.seed_ingredient(hid, 'Тортильї'), 9, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Лайм'), 2, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Томати'), 2, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Червона цибуля'), 1, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Кінза'), 1, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Авокадо'), 1, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Сметана'), 100, 'g'),
    (r_tacos, public.seed_ingredient(hid, 'Часник'), 2, 'pieces'),
    (r_tacos, public.seed_ingredient(hid, 'Копчена паприка'), 1, 'tsp'),
    (r_tacos, public.seed_ingredient(hid, 'Олія'), 15, 'ml'),
    (r_tacos, public.seed_ingredient(hid, 'Сіль'), 1, 'tsp'),
    (r_tacos, public.seed_ingredient(hid, 'Пиво «Корона»'), 3, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Курячі серця з картопляним пюре',
    'Тушковані курячі серця з цибулею у сметанному соусі, подані з картопляним пюре.',
    E'1. Промийте серця, обріжте жир і судини, великі розріжте навпіл.\n2. Почистіть картоплю й поставте варитися в підсоленій воді на 20–25 хв.\n3. Обсмажте нарізану цибулю на олії 4–5 хв до м''якості, додайте серця й смажте ще 5–7 хв на сильному вогні.\n4. Додайте сметану, 100 мл води, сіль і перець; тушкуйте під кришкою на слабкому вогні 25–30 хв до м''якості.\n5. Зробіть пюре з маслом і гарячим молоком. Подавайте серця із соусом на пюре.',
    5,
    50,
    array['56b10742-db56-490f-bda8-931a741575f8/b78dcbc3-aa55-4efb-ab99-2b9f76693472.jpg']
  )
  returning id into r_hearts;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_hearts, public.seed_ingredient(hid, 'Курячі серця'), 750, 'g'),
    (r_hearts, public.seed_ingredient(hid, 'Цибуля'), 1, 'pieces'),
    (r_hearts, public.seed_ingredient(hid, 'Сметана'), 150, 'g'),
    (r_hearts, public.seed_ingredient(hid, 'Олія'), 30, 'ml'),
    (r_hearts, public.seed_ingredient(hid, 'Картопля'), 800, 'g'),
    (r_hearts, public.seed_ingredient(hid, 'Молоко'), 150, 'ml'),
    (r_hearts, public.seed_ingredient(hid, 'Вершкове масло'), 40, 'g'),
    (r_hearts, public.seed_ingredient(hid, 'Сіль'), 2, 'tsp'),
    (r_hearts, public.seed_ingredient(hid, 'Чорний перець'), 0.5, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Печені кролячі ніжки із салатом із томатів, руколи, авокадо та моцарели',
    'Запечені під фольгою кролячі ніжки з часником і травами та легкий салат із томатів, руколи, авокадо й моцарели.',
    E'1. Натріть ніжки сіллю, перцем, прованськими травами, подавленим часником і 2 ст. л. оливкової олії; маринуйте щонайменше 30 хв (можна на ніч у холодильнику).\n2. Розігрійте духовку до 180 °C. Викладіть ніжки у форму, додайте 50 мл води, накрийте фольгою й запікайте 40 хв.\n3. Зніміть фольгу, збільште температуру до 200 °C і запікайте ще 15–20 хв до рум''яної скоринки, поливаючи соком із форми.\n4. Тим часом наріжте томати, авокадо й моцарелу, змішайте з руколою.\n5. Заправте салат 2 ст. л. оливкової олії, бальзаміком і дрібкою солі; подавайте з ніжками.',
    2,
    90,
    array['56b10742-db56-490f-bda8-931a741575f8/e88e8114-6d9a-4086-8652-2e90c2d90011.jpg']
  )
  returning id into r_rabbit;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_rabbit, public.seed_ingredient(hid, 'Кролячі ніжки'), 2, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Часник'), 3, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Прованські трави'), 1, 'tsp'),
    (r_rabbit, public.seed_ingredient(hid, 'Оливкова олія'), 4, 'tbsp'),
    (r_rabbit, public.seed_ingredient(hid, 'Томати'), 2, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Рукола'), 50, 'g'),
    (r_rabbit, public.seed_ingredient(hid, 'Авокадо'), 1, 'pieces'),
    (r_rabbit, public.seed_ingredient(hid, 'Моцарела'), 125, 'g'),
    (r_rabbit, public.seed_ingredient(hid, 'Бальзамічний оцет'), 1, 'tbsp'),
    (r_rabbit, public.seed_ingredient(hid, 'Сіль'), 1.5, 'tsp'),
    (r_rabbit, public.seed_ingredient(hid, 'Чорний перець'), 0.5, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths, video_url)
  values (
    hid,
    'Чилі кон карне',
    'Густе пряне рагу з яловичим фаршем, червоною квасолею й томатами — з рисом і ложкою сметани.',
    E'1. Дрібно наріжте цибулю, болгарський перець і перець чилі, подрібніть часник.\n2. Розігрійте олію в каструлі з товстим дном і обсмажте цибулю з перцем 5–6 хв до м''якості; додайте часник і смажте ще 1 хв.\n3. Додайте фарш і смажте на сильному вогні 6–8 хв, розбиваючи лопаткою, доки не підрум''яниться.\n4. Всипте кумин і копчену паприку, додайте томатну пасту й прогрійте 1–2 хв, помішуючи.\n5. Додайте консервовані томати й 200 мл води, посоліть. Доведіть до кипіння й тушкуйте під кришкою на слабкому вогні 40 хв, час від часу помішуючи.\n6. Додайте промиту квасолю й тушкуйте без кришки ще 15 хв до загустіння. Тим часом промийте рис, залийте 450 мл води, посоліть і варіть під кришкою на мінімальному вогні 12 хв; дайте настоятися 10 хв.\n7. Подавайте чилі з рисом і ложкою сметани.',
    5,
    90,
    array['56b10742-db56-490f-bda8-931a741575f8/923506c0-acc8-4b9b-b338-6ddd87fa47c0.jpg'],
    'https://www.youtube.com/watch?v=acpviCT9oE4'
  )
  returning id into r_chilli;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_chilli, public.seed_ingredient(hid, 'Яловичий фарш'), 500, 'g'),
    (r_chilli, public.seed_ingredient(hid, 'Цибуля'), 2, 'pieces'),
    (r_chilli, public.seed_ingredient(hid, 'Болгарський перець'), 1, 'pieces'),
    (r_chilli, public.seed_ingredient(hid, 'Часник'), 3, 'pieces'),
    (r_chilli, public.seed_ingredient(hid, 'Консервовані томати'), 400, 'g'),
    (r_chilli, public.seed_ingredient(hid, 'Червона квасоля консервована'), 400, 'g'),
    (r_chilli, public.seed_ingredient(hid, 'Томатна паста'), 30, 'g'),
    (r_chilli, public.seed_ingredient(hid, 'Кумин'), 1.5, 'tsp'),
    (r_chilli, public.seed_ingredient(hid, 'Копчена паприка'), 1, 'tsp'),
    (r_chilli, public.seed_ingredient(hid, 'Перець чилі'), 1, 'pieces'),
    (r_chilli, public.seed_ingredient(hid, 'Олія'), 30, 'ml'),
    (r_chilli, public.seed_ingredient(hid, 'Сіль'), 2, 'tsp'),
    (r_chilli, public.seed_ingredient(hid, 'Рис'), 300, 'g'),
    (r_chilli, public.seed_ingredient(hid, 'Сметана'), 150, 'g');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Салат з черрі, авокадо, моцарелою та руколою',
    'Легкий свіжий салат: рукола, помідори черрі, авокадо й моцарела з бальзаміком та оливковою олією.',
    E'1. Руколу промийте й добре обсушіть.\n2. Помідори черрі розріжте навпіл, авокадо почистіть і наріжте кубиками, моцарелу порвіть руками або наріжте шматочками.\n3. Змішайте оливкову олію з бальзамічним оцтом, дрібкою солі й перцем.\n4. Викладіть руколу на тарілки, зверху — черрі, авокадо й моцарелу.\n5. Полийте заправкою безпосередньо перед подачею.',
    2,
    10,
    array['56b10742-db56-490f-bda8-931a741575f8/12f304e4-789a-478d-baa2-33a027e7be76.jpg']
  )
  returning id into r_caprese;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_caprese, public.seed_ingredient(hid, 'Рукола'), 70, 'g'),
    (r_caprese, public.seed_ingredient(hid, 'Помідори черрі'), 250, 'g'),
    (r_caprese, public.seed_ingredient(hid, 'Авокадо'), 1, 'pieces'),
    (r_caprese, public.seed_ingredient(hid, 'Моцарела'), 125, 'g'),
    (r_caprese, public.seed_ingredient(hid, 'Бальзамічний оцет'), 1, 'tbsp'),
    (r_caprese, public.seed_ingredient(hid, 'Оливкова олія'), 2, 'tbsp'),
    (r_caprese, public.seed_ingredient(hid, 'Сіль'), 0.5, 'tsp'),
    (r_caprese, public.seed_ingredient(hid, 'Чорний перець'), 0.25, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Сніданок: яєчня з беконом, черрі та квасолею',
    'Чернетка ситного сніданку: яєчня, хрусткий бекон, підсмажені помідори черрі та квасоля в томатному соусі.',
    E'1. Викладіть бекон на холодну сковороду й смажте на середньому вогні 5–7 хв до хрусткості; перекладіть на тарілку.\n2. Помідори черрі розріжте навпіл і обсмажте у жирі від бекону 2–3 хв.\n3. Квасолю прогрійте в невеликій каструльці 3–4 хв, помішуючи.\n4. На ту саму сковороду додайте олію, розбийте яйця й смажте 3–4 хв, поки білок не схопиться; посоліть і поперчіть.\n5. Викладіть усе на тарілки й подавайте гарячим.',
    2,
    20,
    array['56b10742-db56-490f-bda8-931a741575f8/e85dd56d-07ce-46f7-aff8-bf6d6f18b311.jpg']
  )
  returning id into r_eggs_bacon;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_eggs_bacon, public.seed_ingredient(hid, 'Яйця'), 4, 'pieces'),
    (r_eggs_bacon, public.seed_ingredient(hid, 'Бекон'), 150, 'g'),
    (r_eggs_bacon, public.seed_ingredient(hid, 'Помідори черрі'), 250, 'g'),
    (r_eggs_bacon, public.seed_ingredient(hid, 'Квасоля в томатному соусі'), 400, 'g'),
    (r_eggs_bacon, public.seed_ingredient(hid, 'Олія'), 10, 'ml'),
    (r_eggs_bacon, public.seed_ingredient(hid, 'Сіль'), 0.5, 'tsp'),
    (r_eggs_bacon, public.seed_ingredient(hid, 'Чорний перець'), 0.25, 'tsp');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Творог із грецьким йогуртом, чорницею, медом і чіа',
    'Швидкий білковий сніданок або перекус: кисломолочний сир (творог) із грецьким йогуртом, свіжою чорницею, медом і насінням чіа.',
    E'1. Чорницю промийте й обсушіть.\n2. Змішайте творог із грецьким йогуртом і злегка розімніть виделкою (або збийте блендером для кремової текстури).\n3. Розкладіть по мисках, зверху викладіть чорницю, посипте насінням чіа й полийте медом.',
    2,
    5,
    array['56b10742-db56-490f-bda8-931a741575f8/b09328c9-f4d4-431b-bd0e-6c58a54c9351.jpg']
  )
  returning id into r_tvorog;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_tvorog, public.seed_ingredient(hid, 'Творог'), 350, 'g'),
    (r_tvorog, public.seed_ingredient(hid, 'Грецький йогурт'), 200, 'g'),
    (r_tvorog, public.seed_ingredient(hid, 'Чорниця'), 250, 'g'),
    (r_tvorog, public.seed_ingredient(hid, 'Мед'), 63, 'g'),
    (r_tvorog, public.seed_ingredient(hid, 'Насіння чіа'), 25, 'g');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Овернайт вівсянка',
    'Вівсянка, що готується з вечора: пластівці з молоком, грецьким йогуртом і чіа, вранці — з чорницею та медом.',
    E'1. Увечері змішайте у двох банках вівсяні пластівці, насіння чіа, молоко, грецький йогурт і 1 ст. л. меду.\n2. Добре перемішайте, закрийте кришками й поставте в холодильник щонайменше на 6 год (краще на ніч).\n3. Вранці перемішайте; якщо загусла — додайте трохи молока.\n4. Викладіть зверху чорницю, полийте рештою меду й подавайте холодною.',
    2,
    10,
    array['56b10742-db56-490f-bda8-931a741575f8/5ef2e15c-c976-4c85-a858-25261e098d27.jpg']
  )
  returning id into r_oats;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_oats, public.seed_ingredient(hid, 'Вівсяні пластівці'), 100, 'g'),
    (r_oats, public.seed_ingredient(hid, 'Молоко'), 200, 'ml'),
    (r_oats, public.seed_ingredient(hid, 'Грецький йогурт'), 150, 'g'),
    (r_oats, public.seed_ingredient(hid, 'Насіння чіа'), 12, 'g'),
    (r_oats, public.seed_ingredient(hid, 'Мед'), 42, 'g'),
    (r_oats, public.seed_ingredient(hid, 'Чорниця'), 100, 'g');

  ---------------------------------------------------------------------------
  -- Takeaway & eating out.
  --
  -- Recipe cost comes only from its ingredients, so each of these uses one
  -- priced "portion" ingredient (1 piece = 1 person). That keeps the estimated
  -- cost right and lets it scale with servings.
  ---------------------------------------------------------------------------
  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Кебаб Jamra (на винос)',
    'Кебаб на винос із ресторану Jamra — приблизно 100 PLN на двох.',
    E'1. Замовте кебаб у Jamra на винос.\n2. Заберіть замовлення й подавайте, поки гаряче.',
    2,
    30,
    array['56b10742-db56-490f-bda8-931a741575f8/af221588-7dd4-4e7a-999e-1261b0583394.jpg']
  )
  returning id into r_kebab;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_kebab, public.seed_ingredient(hid, 'Кебаб Jamra (порція)'), 2, 'pieces');

  insert into public.recipes (house_id, title, description, instructions, servings, cooking_time_minutes, image_paths)
  values (
    hid,
    'Ресторан',
    'Вечеря поза домом — орієнтовно 250 PLN на двох.',
    E'1. Оберіть ресторан і за потреби забронюйте столик.\n2. Насолоджуйтеся вечором — сьогодні готувати не треба.',
    2,
    90,
    array['56b10742-db56-490f-bda8-931a741575f8/2a48b5f9-5131-4a48-91bc-a5b0120d164b.jpg']
  )
  returning id into r_restaurant;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, quantity, unit) values
    (r_restaurant, public.seed_ingredient(hid, 'Ресторан (на 1 особу)'), 2, 'pieces');

  ---------------------------------------------------------------------------
  -- Ingredient stock + prices.
  --
  -- Typical regular (non-promo) prices in PLN at Polish supermarkets
  -- (Biedronka / Lidl / Auchan), late 2026. Packaged goods are priced per the
  -- pack you actually buy (e.g. 7.50 per 200 g butter), loose produce per kg or
  -- per piece. Garlic is priced per clove, bread per slice.
  --
  -- Shelf life is a rough "stays fresh for N days after buying" (sealed pack,
  -- stored as usual: fridge for dairy/meat, freezer for shrimp and pelmeni).
  -- NULL = keeps practically forever (salt, sugar, vinegar, honey).
  ---------------------------------------------------------------------------
  -- Create the products no recipe above uses first. An `update … where id =
  -- seed_ingredient(…)` that has to create its row inserts it too late for
  -- the update to see it, so the row would be left without price or stock.
  perform public.seed_ingredient(hid, n) from unnest(array[
    'Йогурт', 'Скір з ягодами', 'Хумус',
    'Яблука', 'Банани', 'Мандарини', 'Горіхи (мікс)',
    'Орегано', 'Пластівці чилі',
    'Морозиво', 'Чипси', 'Протеїновий батончик', 'Печиво', 'Попкорн', 'Будь-який смаколик',
    'Шампунь', 'Гель для душу', 'Дезодорант чоловічий', 'Дезодорант жіночий', 'Фільтр для води',
    'Салат Żabka', 'Кейтеринг: українська кухня (порція)'
  ]) as n;

  -- Dairy & eggs
  update public.ingredients set stock_quantity = 3,   stock_unit = 'l',      price = 5.29, price_quantity = 1,    price_unit = 'l',      shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Молоко');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 6.48, price_quantity = 200,  price_unit = 'g',      shelf_life_days =   30 where id = public.seed_ingredient(hid, 'Вершкове масло');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 2.79, price_quantity = 150,  price_unit = 'g',      shelf_life_days =   14 where id = public.seed_ingredient(hid, 'Сметана');
  update public.ingredients set stock_quantity = 6,    stock_unit = 'pieces', price = 15.59, price_quantity = 10,   price_unit = 'pieces', shelf_life_days =   28 where id = public.seed_ingredient(hid, 'Яйця');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 3.5,  price_quantity = 125,  price_unit = 'g',      shelf_life_days =   14 where id = public.seed_ingredient(hid, 'Моцарела');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 13,   price_quantity = 100,  price_unit = 'g',      shelf_life_days =   90 where id = public.seed_ingredient(hid, 'Пармезан');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 6.5,  price_quantity = 200,  price_unit = 'g',      shelf_life_days =   14 where id = public.seed_ingredient(hid, 'Крем-сир');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 7.85, price_quantity = 350,  price_unit = 'g',      shelf_life_days =    5 where id = public.seed_ingredient(hid, 'Творог');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 4.38, price_quantity = 400,  price_unit = 'g',      shelf_life_days =   14 where id = public.seed_ingredient(hid, 'Грецький йогурт');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 2.5,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   21 where id = public.seed_ingredient(hid, 'Йогурт');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 3.49, price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   21 where id = public.seed_ingredient(hid, 'Скір з ягодами');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 6,    price_quantity = 200,  price_unit = 'g',      shelf_life_days =   10 where id = public.seed_ingredient(hid, 'Хумус');

  -- Vegetables, fruit & herbs
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 3.5,  price_quantity = 1,    price_unit = 'kg',     shelf_life_days =   30 where id = public.seed_ingredient(hid, 'Картопля');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 0.75, price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   30 where id = public.seed_ingredient(hid, 'Цибуля');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 0.8,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   30 where id = public.seed_ingredient(hid, 'Червона цибуля');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 0.3,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   60 where id = public.seed_ingredient(hid, 'Часник');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.8,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Томати');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 7.99, price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    4 where id = public.seed_ingredient(hid, 'Авокадо');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.5,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   21 where id = public.seed_ingredient(hid, 'Лимон');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.25, price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   21 where id = public.seed_ingredient(hid, 'Лайм');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 5.5,  price_quantity = 100,  price_unit = 'g',      shelf_life_days =    4 where id = public.seed_ingredient(hid, 'Рукола');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 6,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    5 where id = public.seed_ingredient(hid, 'Свіжий базилік');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 5,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Кінза');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 2.5,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Зелена цибуля');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 6,    price_quantity = 250,  price_unit = 'g',      shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Помідори черрі');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 13,   price_quantity = 250,  price_unit = 'g',      shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Чорниця');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 2.5,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   10 where id = public.seed_ingredient(hid, 'Болгарський перець');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   10 where id = public.seed_ingredient(hid, 'Перець чилі');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 0.8,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   21 where id = public.seed_ingredient(hid, 'Яблука');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 7,    price_quantity = 1,    price_unit = 'kg',     shelf_life_days =    4 where id = public.seed_ingredient(hid, 'Банани');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 0.7,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =   14 where id = public.seed_ingredient(hid, 'Мандарини');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 7,    price_quantity = 100,  price_unit = 'g',      shelf_life_days =  180 where id = public.seed_ingredient(hid, 'Горіхи (мікс)');

  -- Meat & fish
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 1.8,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    2 where id = public.seed_ingredient(hid, 'Курячі ніжки');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 20,   price_quantity = 1000, price_unit = 'g',      shelf_life_days =    2 where id = public.seed_ingredient(hid, 'Курячі серця');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 15,   price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    2 where id = public.seed_ingredient(hid, 'Кролячі ніжки');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 15,   price_quantity = 100,  price_unit = 'g',      shelf_life_days =   30 where id = public.seed_ingredient(hid, 'Гуанчіале');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 90,   price_quantity = 1000, price_unit = 'g',      shelf_life_days =    2 where id = public.seed_ingredient(hid, 'Філе лосося');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 13,   price_quantity = 100,  price_unit = 'g',      shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Слабосолений лосось');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 56.9, price_quantity = 1000, price_unit = 'g',      shelf_life_days =   90 where id = public.seed_ingredient(hid, 'Креветки');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 7,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Оселедець');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 6,    price_quantity = 100,  price_unit = 'g',      shelf_life_days =   14 where id = public.seed_ingredient(hid, 'Бекон');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 18.5, price_quantity = 500,  price_unit = 'g',      shelf_life_days =    2 where id = public.seed_ingredient(hid, 'Яловичий фарш');

  -- Grains, pasta, bread & dough
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 3,    price_quantity = 1,    price_unit = 'kg',     shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Борошно');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 9,    price_quantity = 1000, price_unit = 'g',      shelf_life_days =  730 where id = public.seed_ingredient(hid, 'Рис');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 4.5,  price_quantity = 400,  price_unit = 'g',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Гречка');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 5.5,  price_quantity = 500,  price_unit = 'g',      shelf_life_days =  730 where id = public.seed_ingredient(hid, 'Спагеті');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 0.6,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    4 where id = public.seed_ingredient(hid, 'Хліб');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 7,    price_quantity = 8,    price_unit = 'pieces', shelf_life_days =   30 where id = public.seed_ingredient(hid, 'Тортильї');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 7,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    7 where id = public.seed_ingredient(hid, 'Тісто для піци');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 12,   price_quantity = 500,  price_unit = 'g',      shelf_life_days =   90 where id = public.seed_ingredient(hid, 'Пельмені');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 13,   price_quantity = 10,   price_unit = 'pieces', shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Норі');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 4,    price_quantity = 500,  price_unit = 'g',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Вівсяні пластівці');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 5,    price_quantity = 400,  price_unit = 'g',      shelf_life_days =  730 where id = public.seed_ingredient(hid, 'Квасоля в томатному соусі');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 5.5,  price_quantity = 400,  price_unit = 'g',      shelf_life_days =  730 where id = public.seed_ingredient(hid, 'Червона квасоля консервована');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 6.5,  price_quantity = 400,  price_unit = 'g',      shelf_life_days =  730 where id = public.seed_ingredient(hid, 'Консервовані томати');

  -- Oils, vinegars & sauces
  update public.ingredients set stock_quantity = 0,    stock_unit = 'ml',     price = 29,   price_quantity = 500,  price_unit = 'ml',     shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Оливкова олія');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'l',      price = 9,    price_quantity = 1,    price_unit = 'l',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Олія');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'ml',     price = 14,   price_quantity = 150,  price_unit = 'ml',     shelf_life_days =  180 where id = public.seed_ingredient(hid, 'Кунжутна олія');
  update public.ingredients set stock_quantity = 0.2,  stock_unit = 'l',      price = 3,    price_quantity = 500,  price_unit = 'ml',     shelf_life_days = null where id = public.seed_ingredient(hid, 'Оцет');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'ml',     price = 9,    price_quantity = 250,  price_unit = 'ml',     shelf_life_days = null where id = public.seed_ingredient(hid, 'Бальзамічний оцет');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'ml',     price = 28,   price_quantity = 1000, price_unit = 'ml',     shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Соєвий соус');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 7.24, price_quantity = 190,  price_unit = 'g',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Томатна паста');

  -- Salt, sugar & spices
  update public.ingredients set stock_quantity = 0.5,  stock_unit = 'kg',     price = 2,    price_quantity = 1,    price_unit = 'kg',     shelf_life_days = null where id = public.seed_ingredient(hid, 'Сіль');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'kg',     price = 3.5,  price_quantity = 1,    price_unit = 'kg',     shelf_life_days = null where id = public.seed_ingredient(hid, 'Цукор');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 3,    price_quantity = 20,   price_unit = 'g',      shelf_life_days =  730 where id = public.seed_ingredient(hid, 'Чорний перець');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 3.5,  price_quantity = 20,   price_unit = 'g',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Копчена паприка');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 2.5,  price_quantity = 10,   price_unit = 'g',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Прованські трави');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 2,    price_quantity = 20,   price_unit = 'g',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Кумин');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 2.5,  price_quantity = 10,   price_unit = 'g',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Орегано');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 3.5,  price_quantity = 20,   price_unit = 'g',      shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Пластівці чилі');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 3.5,  price_quantity = 100,  price_unit = 'g',      shelf_life_days =  180 where id = public.seed_ingredient(hid, 'Кунжут');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 6,    price_quantity = 100,  price_unit = 'g',      shelf_life_days =  730 where id = public.seed_ingredient(hid, 'Насіння чіа');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'g',      price = 35,   price_quantity = 1000, price_unit = 'g',      shelf_life_days = null where id = public.seed_ingredient(hid, 'Мед');

  -- Drinks & treats
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 4.4,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days =  180 where id = public.seed_ingredient(hid, 'Пиво «Корона»');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 8.59, price_quantity = 1,    price_unit = 'pieces', shelf_life_days =  180 where id = public.seed_ingredient(hid, 'Шоколад «Кіндер»');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 6,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =  365 where id = public.seed_ingredient(hid, 'Морозиво');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 7,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =  120 where id = public.seed_ingredient(hid, 'Чипси');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 5,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =  180 where id = public.seed_ingredient(hid, 'Протеїновий батончик');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 5,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =  180 where id = public.seed_ingredient(hid, 'Печиво');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 4,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days =  180 where id = public.seed_ingredient(hid, 'Попкорн');
  -- A placeholder for "some treat, not decided yet": an average treat price,
  -- so a planned-but-undecided treat is still priced and bought.
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 8,    price_quantity = 1,    price_unit = 'pieces', shelf_life_days = null where id = public.seed_ingredient(hid, 'Будь-який смаколик');

  -- Household & personal care (Rossmann / Biedronka; filter = Brita-style cartridge)
  update public.ingredients set stock_quantity = 0,    stock_unit = 'ml',     price = 15,   price_quantity = 400,  price_unit = 'ml',     shelf_life_days = 1095 where id = public.seed_ingredient(hid, 'Шампунь');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'ml',     price = 10,   price_quantity = 400,  price_unit = 'ml',     shelf_life_days = 1095 where id = public.seed_ingredient(hid, 'Гель для душу');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'ml',     price = 14,   price_quantity = 150,  price_unit = 'ml',     shelf_life_days = 1095 where id = public.seed_ingredient(hid, 'Дезодорант чоловічий');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'ml',     price = 13,   price_quantity = 150,  price_unit = 'ml',     shelf_life_days = 1095 where id = public.seed_ingredient(hid, 'Дезодорант жіночий');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 25,   price_quantity = 1,    price_unit = 'pieces', shelf_life_days = null where id = public.seed_ingredient(hid, 'Фільтр для води');

  -- Takeaway & eating out (price per person)
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 50,   price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    1 where id = public.seed_ingredient(hid, 'Кебаб Jamra (порція)');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 125,  price_quantity = 1,    price_unit = 'pieces', shelf_life_days = null where id = public.seed_ingredient(hid, 'Ресторан (на 1 особу)');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 12,   price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    2 where id = public.seed_ingredient(hid, 'Салат Żabka');
  update public.ingredients set stock_quantity = 0,    stock_unit = 'pieces', price = 30,   price_quantity = 1,    price_unit = 'pieces', shelf_life_days =    2 where id = public.seed_ingredient(hid, 'Кейтеринг: українська кухня (порція)');

  ---------------------------------------------------------------------------
  -- Pack sizes: how each product is sold, so the shopping list buys whole
  -- packs (15 ml of olive oil → one 500 ml bottle). Packaged goods above are
  -- priced per the pack you buy, so that is the pack; the exceptions are
  -- produce, meat and fish bought loose by weight (no pack: buy what's
  -- needed), garlic (priced per clove, sold by the head) and bread (priced
  -- per slice, sold by the loaf).
  ---------------------------------------------------------------------------
  update public.ingredients set pack_quantity = price_quantity, pack_unit = coalesce(price_unit, 'pieces')
    where house_id = hid and price is not null;
  update public.ingredients set pack_quantity = null, pack_unit = null
    where id in (
      public.seed_ingredient(hid, 'Картопля'),
      public.seed_ingredient(hid, 'Банани'),
      public.seed_ingredient(hid, 'Курячі серця'),
      public.seed_ingredient(hid, 'Філе лосося'),
      public.seed_ingredient(hid, 'Креветки')
    );
  update public.ingredients set pack_quantity = 10, pack_unit = 'pieces' where id = public.seed_ingredient(hid, 'Часник');
  update public.ingredients set pack_quantity = 12, pack_unit = 'pieces' where id = public.seed_ingredient(hid, 'Хліб');

  ---------------------------------------------------------------------------
  -- Store sections: the shopping list groups items by them, so what sits
  -- together in the shop is listed together. Everything else (bread,
  -- tortillas, pizza dough, nori, beer, takeaway…) stays uncategorized ("Other").
  -- Shrimp and pelmeni are bought frozen, so they sit with the frozen goods.
  ---------------------------------------------------------------------------
  update public.ingredients set category = 'produce'
    where id in (
      public.seed_ingredient(hid, 'Картопля'),
      public.seed_ingredient(hid, 'Цибуля'),
      public.seed_ingredient(hid, 'Червона цибуля'),
      public.seed_ingredient(hid, 'Часник'),
      public.seed_ingredient(hid, 'Томати'),
      public.seed_ingredient(hid, 'Авокадо'),
      public.seed_ingredient(hid, 'Лимон'),
      public.seed_ingredient(hid, 'Лайм'),
      public.seed_ingredient(hid, 'Рукола'),
      public.seed_ingredient(hid, 'Свіжий базилік'),
      public.seed_ingredient(hid, 'Кінза'),
      public.seed_ingredient(hid, 'Зелена цибуля'),
      public.seed_ingredient(hid, 'Помідори черрі'),
      public.seed_ingredient(hid, 'Чорниця'),
      public.seed_ingredient(hid, 'Болгарський перець'),
      public.seed_ingredient(hid, 'Перець чилі'),
      public.seed_ingredient(hid, 'Яблука'),
      public.seed_ingredient(hid, 'Банани'),
      public.seed_ingredient(hid, 'Мандарини')
    );
  update public.ingredients set category = 'meat'
    where id in (
      public.seed_ingredient(hid, 'Курячі ніжки'),
      public.seed_ingredient(hid, 'Курячі серця'),
      public.seed_ingredient(hid, 'Кролячі ніжки'),
      public.seed_ingredient(hid, 'Гуанчіале'),
      public.seed_ingredient(hid, 'Філе лосося'),
      public.seed_ingredient(hid, 'Слабосолений лосось'),
      public.seed_ingredient(hid, 'Оселедець'),
      public.seed_ingredient(hid, 'Бекон'),
      public.seed_ingredient(hid, 'Яловичий фарш')
    );
  update public.ingredients set category = 'dairy'
    where id in (
      public.seed_ingredient(hid, 'Молоко'),
      public.seed_ingredient(hid, 'Вершкове масло'),
      public.seed_ingredient(hid, 'Сметана'),
      public.seed_ingredient(hid, 'Яйця'),
      public.seed_ingredient(hid, 'Моцарела'),
      public.seed_ingredient(hid, 'Пармезан'),
      public.seed_ingredient(hid, 'Крем-сир'),
      public.seed_ingredient(hid, 'Творог'),
      public.seed_ingredient(hid, 'Грецький йогурт'),
      public.seed_ingredient(hid, 'Йогурт'),
      public.seed_ingredient(hid, 'Скір з ягодами')
    );
  update public.ingredients set category = 'grains'
    where id in (
      public.seed_ingredient(hid, 'Борошно'),
      public.seed_ingredient(hid, 'Рис'),
      public.seed_ingredient(hid, 'Гречка'),
      public.seed_ingredient(hid, 'Спагеті'),
      public.seed_ingredient(hid, 'Вівсяні пластівці')
    );
  update public.ingredients set category = 'cooking'
    where id in (
      public.seed_ingredient(hid, 'Оливкова олія'),
      public.seed_ingredient(hid, 'Олія'),
      public.seed_ingredient(hid, 'Кунжутна олія'),
      public.seed_ingredient(hid, 'Оцет'),
      public.seed_ingredient(hid, 'Бальзамічний оцет'),
      public.seed_ingredient(hid, 'Соєвий соус'),
      public.seed_ingredient(hid, 'Томатна паста'),
      public.seed_ingredient(hid, 'Консервовані томати'),
      public.seed_ingredient(hid, 'Квасоля в томатному соусі'),
      public.seed_ingredient(hid, 'Червона квасоля консервована'),
      public.seed_ingredient(hid, 'Сіль'),
      public.seed_ingredient(hid, 'Цукор'),
      public.seed_ingredient(hid, 'Чорний перець'),
      public.seed_ingredient(hid, 'Копчена паприка'),
      public.seed_ingredient(hid, 'Прованські трави'),
      public.seed_ingredient(hid, 'Кумин'),
      public.seed_ingredient(hid, 'Орегано'),
      public.seed_ingredient(hid, 'Пластівці чилі'),
      public.seed_ingredient(hid, 'Кунжут'),
      public.seed_ingredient(hid, 'Насіння чіа'),
      public.seed_ingredient(hid, 'Мед')
    );
  update public.ingredients set category = 'snacks'
    where id in (
      public.seed_ingredient(hid, 'Горіхи (мікс)'),
      public.seed_ingredient(hid, 'Шоколад «Кіндер»'),
      public.seed_ingredient(hid, 'Чипси'),
      public.seed_ingredient(hid, 'Протеїновий батончик'),
      public.seed_ingredient(hid, 'Печиво'),
      public.seed_ingredient(hid, 'Попкорн'),
      public.seed_ingredient(hid, 'Будь-який смаколик')
    );
  update public.ingredients set category = 'household'
    where id in (
      public.seed_ingredient(hid, 'Шампунь'),
      public.seed_ingredient(hid, 'Гель для душу'),
      public.seed_ingredient(hid, 'Дезодорант чоловічий'),
      public.seed_ingredient(hid, 'Дезодорант жіночий'),
      public.seed_ingredient(hid, 'Фільтр для води')
    );
  update public.ingredients set category = 'frozen'
    where id in (
      public.seed_ingredient(hid, 'Креветки'),
      public.seed_ingredient(hid, 'Пельмені'),
      public.seed_ingredient(hid, 'Морозиво')
    );

  ---------------------------------------------------------------------------
  -- Snack & Treat: which ingredients the meal plan's Snack & Treat slot offers
  -- (as one-click chips), how much one serving is, and the calendar emoji.
  ---------------------------------------------------------------------------
  -- Snacks
  update public.ingredients set snack_kind = 'snack', serving_quantity = 30,  serving_unit = 'g',      icon = '🥜' where id = public.seed_ingredient(hid, 'Горіхи (мікс)');
  update public.ingredients set snack_kind = 'snack', serving_quantity = 1,   serving_unit = 'pieces', icon = '🍎' where id = public.seed_ingredient(hid, 'Яблука');
  update public.ingredients set snack_kind = 'snack', serving_quantity = 200, serving_unit = 'g',      icon = '🍌' where id = public.seed_ingredient(hid, 'Банани');
  update public.ingredients set snack_kind = 'snack', serving_quantity = 1,   serving_unit = 'pieces', icon = '🥛' where id = public.seed_ingredient(hid, 'Йогурт');
  update public.ingredients set snack_kind = 'snack', serving_quantity = 1,   serving_unit = 'pieces', icon = '🫐' where id = public.seed_ingredient(hid, 'Скір з ягодами');
  update public.ingredients set snack_kind = 'snack', serving_quantity = 2,   serving_unit = 'pieces', icon = '🍊' where id = public.seed_ingredient(hid, 'Мандарини');
  update public.ingredients set snack_kind = 'snack', serving_quantity = 1,   serving_unit = 'pieces', icon = '💪' where id = public.seed_ingredient(hid, 'Протеїновий батончик');
  update public.ingredients set snack_kind = 'snack', serving_quantity = 100, serving_unit = 'g',      icon = '🥙' where id = public.seed_ingredient(hid, 'Хумус');
  -- Treats
  update public.ingredients set snack_kind = 'treat', serving_quantity = 1,   serving_unit = 'pieces', icon = '🍫' where id = public.seed_ingredient(hid, 'Шоколад «Кіндер»');
  update public.ingredients set snack_kind = 'treat', serving_quantity = 1,   serving_unit = 'pieces', icon = '🍦' where id = public.seed_ingredient(hid, 'Морозиво');
  update public.ingredients set snack_kind = 'treat', serving_quantity = 1,   serving_unit = 'pieces', icon = '🍟' where id = public.seed_ingredient(hid, 'Чипси');
  update public.ingredients set snack_kind = 'treat', serving_quantity = 1,   serving_unit = 'pieces', icon = '🍪' where id = public.seed_ingredient(hid, 'Печиво');
  update public.ingredients set snack_kind = 'treat', serving_quantity = 1,   serving_unit = 'pieces', icon = '🍿' where id = public.seed_ingredient(hid, 'Попкорн');
  update public.ingredients set snack_kind = 'treat', serving_quantity = 1,   serving_unit = 'pieces', icon = '🍺' where id = public.seed_ingredient(hid, 'Пиво «Корона»');
  update public.ingredients set snack_kind = 'treat', serving_quantity = 1,   serving_unit = 'pieces', icon = '🍬' where id = public.seed_ingredient(hid, 'Будь-який смаколик');
  -- Not a snack, but planned as a product at breakfast: one salad a serving.
  update public.ingredients set                       serving_quantity = 1,   serving_unit = 'pieces', icon = '🥗' where id = public.seed_ingredient(hid, 'Салат Żabka');
  -- Catering: one portion a serving.
  update public.ingredients set                       serving_quantity = 1,   serving_unit = 'pieces', icon = '🍲' where id = public.seed_ingredient(hid, 'Кейтеринг: українська кухня (порція)');

  ---------------------------------------------------------------------------
  -- Meal plan: a sample menu for this week and next (weeks start on Monday).
  -- Lunch is mostly left empty on purpose, so there are slots to try adding dishes.
  ---------------------------------------------------------------------------
  wk := date_trunc('week', current_date)::date;

  insert into public.meal_plan_entries (house_id, date, meal, recipe_id) values
    -- Week 1
    -- Mon
    (hid, wk + 0, 'breakfast', r_tvorog),
    (hid, wk + 0, 'dinner',    r_hearts),
    -- Tue
    (hid, wk + 1, 'lunch',     r_rice),
    (hid, wk + 1, 'dinner',    r_hearts),
    -- Wed
    (hid, wk + 2, 'breakfast', r_tvorog),
    (hid, wk + 2, 'lunch',     r_hearts),
    (hid, wk + 2, 'dinner',    r_carbonara),
    -- Thu
    (hid, wk + 3, 'breakfast', r_eggs_bacon),
    (hid, wk + 3, 'dinner',    r_carbonara),
    -- Fri
    (hid, wk + 4, 'breakfast', r_tvorog),
    (hid, wk + 4, 'lunch',     r_pelmeni),
    (hid, wk + 4, 'dinner',    r_shrimp),
    -- Sat
    (hid, wk + 5, 'breakfast', r_oats),
    (hid, wk + 5, 'lunch',     r_kebab),
    (hid, wk + 5, 'dinner',    r_rabbit),
    -- Sun
    (hid, wk + 6, 'breakfast', r_sandwich),
    (hid, wk + 6, 'lunch',     r_blini),
    (hid, wk + 6, 'dinner',    r_chilli),

    -- Week 2
    -- Mon
    (hid, wk + 7,  'breakfast', r_tvorog),
    (hid, wk + 7,  'lunch',     r_blini),
    (hid, wk + 7,  'dinner',    r_chilli),
    -- Tue
    (hid, wk + 8,  'lunch',     r_chilli),
    (hid, wk + 8,  'dinner',    r_grechka),
    -- Wed
    (hid, wk + 9,  'breakfast', r_tvorog),
    (hid, wk + 9,  'lunch',     r_blini),
    (hid, wk + 9,  'dinner',    r_herring),
    -- Thu
    (hid, wk + 10, 'breakfast', r_eggs_bacon),
    (hid, wk + 10, 'dinner',    r_caprese),
    -- Fri
    (hid, wk + 11, 'breakfast', r_tvorog),
    (hid, wk + 11, 'lunch',     r_pelmeni),
    (hid, wk + 11, 'dinner',    r_tacos),
    -- Sat
    (hid, wk + 12, 'breakfast', r_oats),
    (hid, wk + 12, 'lunch',     r_kebab),
    (hid, wk + 12, 'dinner',    r_puree),
    -- Sun
    (hid, wk + 13, 'breakfast', r_sandwich),
    (hid, wk + 13, 'lunch',     r_draniki),
    (hid, wk + 13, 'dinner',    r_restaurant);

  -- Sunday's chili is one batch: Monday's dinner and Tuesday's lunch are its
  -- leftovers (warmed up, no shopping, no cost).
  update public.meal_plan_entries
  set leftover_of = (
    select id from public.meal_plan_entries
    where house_id = hid and date = wk + 6 and meal = 'dinner' and recipe_id = r_chilli
  )
  where house_id = hid and recipe_id = r_chilli and date in (wk + 7, wk + 8);

  -- Sunday's meat crepes are one batch (6 servings): Monday's and Wednesday's
  -- lunches are its leftovers.
  update public.meal_plan_entries
  set leftover_of = (
    select id from public.meal_plan_entries
    where house_id = hid and date = wk + 6 and meal = 'lunch' and recipe_id = r_blini
  )
  where house_id = hid and recipe_id = r_blini and date in (wk + 7, wk + 9);

  -- Monday's chicken hearts are one batch (5 servings): Tuesday's dinner for
  -- two and Wednesday's lunch for one are its leftovers.
  update public.meal_plan_entries
  set leftover_of = (
    select id from public.meal_plan_entries
    where house_id = hid and date = wk + 0 and meal = 'dinner' and recipe_id = r_hearts
  )
  where house_id = hid and recipe_id = r_hearts and date in (wk + 1, wk + 2);
  update public.meal_plan_entries
  set portions = 1
  where house_id = hid and recipe_id = r_hearts and date = wk + 2;

  -- Wednesday's carbonara is one batch (4 servings): Thursday's dinner is its
  -- leftovers.
  update public.meal_plan_entries
  set leftover_of = (
    select id from public.meal_plan_entries
    where house_id = hid and date = wk + 2 and meal = 'dinner' and recipe_id = r_carbonara
  )
  where house_id = hid and recipe_id = r_carbonara and date = wk + 3;

  -- Ready-made food planned as products, not recipes: a Żabka salad each for
  -- Tuesday breakfast both weeks (12 PLN a serving), and one portion of
  -- Ukrainian catering for the first Monday's lunch (30 PLN).
  insert into public.meal_plan_entries (house_id, date, meal, ingredient_id, quantity, unit) values
    (hid, wk + 0, 'lunch',     public.seed_ingredient(hid, 'Кейтеринг: українська кухня (порція)'), 1, 'pieces'),
    (hid, wk + 1, 'breakfast', public.seed_ingredient(hid, 'Салат Żabka'), 2, 'pieces'),
    (hid, wk + 8, 'breakfast', public.seed_ingredient(hid, 'Салат Żabka'), 2, 'pieces');

  -- Snack & Treat: the same routine every week. Quantities are for two people
  -- (one serving each), so they are priced and end up on the shopping list.
  -- No treats planned for now (Kinder, ice cream and "any treat" were taken out).
  for d in 0..1 loop
    insert into public.meal_plan_entries (house_id, date, meal, ingredient_id, quantity, unit, position) values
      (hid, wk + d * 7 + 0, 'snack', public.seed_ingredient(hid, 'Горіхи (мікс)'),       60,  'g',      0),
      (hid, wk + d * 7 + 1, 'snack', public.seed_ingredient(hid, 'Яблука'),              2,   'pieces', 0),
      (hid, wk + d * 7 + 1, 'snack', public.seed_ingredient(hid, 'Банани'),              400, 'g',      1),
      (hid, wk + d * 7 + 2, 'snack', public.seed_ingredient(hid, 'Йогурт'),              2,   'pieces', 0),
      (hid, wk + d * 7 + 3, 'snack', public.seed_ingredient(hid, 'Хумус'),               200, 'g',      0),
      (hid, wk + d * 7 + 4, 'snack', public.seed_ingredient(hid, 'Скір з ягодами'),      2,   'pieces', 0),
      (hid, wk + d * 7 + 5, 'snack', public.seed_ingredient(hid, 'Мандарини'),           4,   'pieces', 0),
      (hid, wk + d * 7 + 6, 'snack', public.seed_ingredient(hid, 'Протеїновий батончик'), 2,  'pieces', 0);
  end loop;

  -- Every sample ingredient's name in the app's languages (names above are
  -- Ukrainian, as typed), so the samples read right in any language without
  -- waiting for the automatic translation.
  update public.ingredients as i
  set translations = jsonb_build_object('en', v.en, 'uk', v.uk, 'ru', v.ru, 'pl', v.pl)
  from (values
    ('Авокадо', 'Avocado', 'Авокадо', 'Awokado'),
    ('Бальзамічний оцет', 'Balsamic vinegar', 'Бальзамический уксус', 'Ocet balsamiczny'),
    ('Банани', 'Bananas', 'Бананы', 'Banany'),
    ('Бекон', 'Bacon', 'Бекон', 'Boczek'),
    ('Болгарський перець', 'Bell pepper', 'Болгарский перец', 'Papryka'),
    ('Борошно', 'Flour', 'Мука', 'Mąka'),
    ('Будь-який смаколик', 'Any treat', 'Любое лакомство', 'Dowolny smakołyk'),
    ('Вершкове масло', 'Butter', 'Сливочное масло', 'Masło'),
    ('Вівсяні пластівці', 'Rolled oats', 'Овсяные хлопья', 'Płatki owsiane'),
    ('Гель для душу', 'Shower gel', 'Гель для душа', 'Żel pod prysznic'),
    ('Горіхи (мікс)', 'Nuts (mix)', 'Орехи (микс)', 'Orzechy (mix)'),
    ('Грецький йогурт', 'Greek yogurt', 'Греческий йогурт', 'Jogurt grecki'),
    ('Гречка', 'Buckwheat', 'Гречка', 'Kasza gryczana'),
    ('Гуанчіале', 'Guanciale', 'Гуанчиале', 'Guanciale'),
    ('Дезодорант жіночий', 'Women''s deodorant', 'Женский дезодорант', 'Dezodorant damski'),
    ('Дезодорант чоловічий', 'Men''s deodorant', 'Мужской дезодорант', 'Dezodorant męski'),
    ('Зелена цибуля', 'Green onions', 'Зелёный лук', 'Zielona cebulka'),
    ('Йогурт', 'Yogurt', 'Йогурт', 'Jogurt'),
    ('Картопля', 'Potatoes', 'Картофель', 'Ziemniaki'),
    ('Квасоля в томатному соусі', 'Beans in tomato sauce', 'Фасоль в томатном соусе', 'Fasola w sosie pomidorowym'),
    ('Кебаб Jamra (порція)', 'Jamra kebab (portion)', 'Кебаб Jamra (порция)', 'Kebab Jamra (porcja)'),
    ('Кейтеринг: українська кухня (порція)', 'Ukrainian cuisine catering (portion)', 'Кейтеринг: украинская кухня (порция)', 'Catering: kuchnia ukraińska (porcja)'),
    ('Консервовані томати', 'Canned tomatoes', 'Консервированные томаты', 'Pomidory z puszki'),
    ('Копчена паприка', 'Smoked paprika', 'Копчёная паприка', 'Papryka wędzona'),
    ('Креветки', 'Shrimp', 'Креветки', 'Krewetki'),
    ('Крем-сир', 'Cream cheese', 'Сливочный сыр', 'Serek śmietankowy'),
    ('Кролячі ніжки', 'Rabbit legs', 'Кроличьи ножки', 'Udka królika'),
    ('Кумин', 'Cumin', 'Кумин', 'Kumin'),
    ('Кунжут', 'Sesame seeds', 'Кунжут', 'Sezam'),
    ('Кунжутна олія', 'Sesame oil', 'Кунжутное масло', 'Olej sezamowy'),
    ('Курячі ніжки', 'Chicken legs', 'Куриные ножки', 'Udka kurczaka'),
    ('Курячі серця', 'Chicken hearts', 'Куриные сердечки', 'Serca kurczaka'),
    ('Кінза', 'Cilantro', 'Кинза', 'Kolendra'),
    ('Лайм', 'Lime', 'Лайм', 'Limonka'),
    ('Лимон', 'Lemon', 'Лимон', 'Cytryna'),
    ('Мандарини', 'Tangerines', 'Мандарины', 'Mandarynki'),
    ('Мед', 'Honey', 'Мёд', 'Miód'),
    ('Молоко', 'Milk', 'Молоко', 'Mleko'),
    ('Морозиво', 'Ice cream', 'Мороженое', 'Lody'),
    ('Моцарела', 'Mozzarella', 'Моцарелла', 'Mozzarella'),
    ('Насіння чіа', 'Chia seeds', 'Семена чиа', 'Nasiona chia'),
    ('Норі', 'Nori', 'Нори', 'Nori'),
    ('Оливкова олія', 'Olive oil', 'Оливковое масло', 'Oliwa z oliwek'),
    ('Олія', 'Vegetable oil', 'Растительное масло', 'Olej'),
    ('Орегано', 'Oregano', 'Орегано', 'Oregano'),
    ('Оселедець', 'Herring', 'Сельдь', 'Śledź'),
    ('Оцет', 'Vinegar', 'Уксус', 'Ocet'),
    ('Пармезан', 'Parmesan', 'Пармезан', 'Parmezan'),
    ('Пельмені', 'Pelmeni', 'Пельмени', 'Pielmieni'),
    ('Перець чилі', 'Chili pepper', 'Перец чили', 'Papryczka chili'),
    ('Печиво', 'Cookies', 'Печенье', 'Ciastka'),
    ('Пиво «Корона»', 'Corona beer', 'Пиво «Корона»', 'Piwo Corona'),
    ('Пластівці чилі', 'Chili flakes', 'Хлопья чили', 'Płatki chili'),
    ('Помідори черрі', 'Cherry tomatoes', 'Помидоры черри', 'Pomidorki koktajlowe'),
    ('Попкорн', 'Popcorn', 'Попкорн', 'Popcorn'),
    ('Прованські трави', 'Herbes de Provence', 'Прованские травы', 'Zioła prowansalskie'),
    ('Протеїновий батончик', 'Protein bar', 'Протеиновый батончик', 'Baton proteinowy'),
    ('Ресторан (на 1 особу)', 'Restaurant (per person)', 'Ресторан (на 1 человека)', 'Restauracja (na osobę)'),
    ('Рис', 'Rice', 'Рис', 'Ryż'),
    ('Рукола', 'Arugula', 'Руккола', 'Rukola'),
    ('Салат Żabka', 'Żabka salad', 'Салат Żabka', 'Sałatka Żabka'),
    ('Свіжий базилік', 'Fresh basil', 'Свежий базилик', 'Świeża bazylia'),
    ('Скір з ягодами', 'Skyr with berries', 'Скир с ягодами', 'Skyr z owocami'),
    ('Слабосолений лосось', 'Lightly salted salmon', 'Слабосолёный лосось', 'Łosoś lekko solony'),
    ('Сметана', 'Sour cream', 'Сметана', 'Śmietana'),
    ('Соєвий соус', 'Soy sauce', 'Соевый соус', 'Sos sojowy'),
    ('Спагеті', 'Spaghetti', 'Спагетти', 'Spaghetti'),
    ('Сіль', 'Salt', 'Соль', 'Sól'),
    ('Творог', 'Cottage cheese', 'Творог', 'Twaróg'),
    ('Томати', 'Tomatoes', 'Томаты', 'Pomidory'),
    ('Томатна паста', 'Tomato paste', 'Томатная паста', 'Koncentrat pomidorowy'),
    ('Тортильї', 'Tortillas', 'Тортильи', 'Tortille'),
    ('Тісто для піци', 'Pizza dough', 'Тесто для пиццы', 'Ciasto na pizzę'),
    ('Філе лосося', 'Salmon fillet', 'Филе лосося', 'Filet z łososia'),
    ('Фільтр для води', 'Water filter', 'Фильтр для воды', 'Filtr do wody'),
    ('Хліб', 'Bread', 'Хлеб', 'Chleb'),
    ('Хумус', 'Hummus', 'Хумус', 'Hummus'),
    ('Цибуля', 'Onions', 'Лук', 'Cebula'),
    ('Цукор', 'Sugar', 'Сахар', 'Cukier'),
    ('Часник', 'Garlic', 'Чеснок', 'Czosnek'),
    ('Червона квасоля консервована', 'Canned red kidney beans', 'Красная фасоль консервированная', 'Czerwona fasola z puszki'),
    ('Червона цибуля', 'Red onion', 'Красный лук', 'Czerwona cebula'),
    ('Чипси', 'Chips', 'Чипсы', 'Chipsy'),
    ('Чорний перець', 'Black pepper', 'Чёрный перец', 'Czarny pieprz'),
    ('Чорниця', 'Blueberries', 'Черника', 'Borówki'),
    ('Шампунь', 'Shampoo', 'Шампунь', 'Szampon'),
    ('Шоколад «Кіндер»', 'Kinder chocolate', 'Шоколад «Киндер»', 'Czekolada Kinder'),
    ('Яблука', 'Apples', 'Яблоки', 'Jabłka'),
    ('Яйця', 'Eggs', 'Яйца', 'Jajka'),
    ('Яловичий фарш', 'Ground beef', 'Говяжий фарш', 'Mielona wołowina')
  ) as v (uk, en, ru, pl)
  where i.house_id = hid and i.name = v.uk;

end $$;

-- Clean up the temporary helper.
drop function if exists public.seed_ingredient(uuid, text);
