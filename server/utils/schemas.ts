import { z } from 'zod'
import { UNIT_CODES } from './units'
import { MAX_PORTIONS } from '#shared/utils/mealPortions'
import { MAX_VIDEO_URL_LENGTH, isHttpUrl } from '#shared/utils/video'
import { LOCALE_CODES, type NameTranslations } from '#shared/utils/locales'

// Reusable primitives -------------------------------------------------------

// Units are restricted to the fixed, canonical set (see `server/utils/units.ts`).
export const unitSchema = z.enum(UNIT_CODES).nullable().optional()

export const ingredientSchema = z.object({
  // The house ingredient this line uses. Unset = a new ingredient, created
  // from `name`; when set, `name` is only the label the user saw.
  ingredientId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, 'Ingredient name is required').max(200),
  quantity: z.number().nonnegative().nullable().optional(),
  unit: unitSchema,
  // Optional typical (non-sale) price for this ingredient, entered inline in
  // the recipe form. When present it is upserted into the house-scoped
  // ingredient price catalog so the price is reused across all recipes.
  // `price` is for `priceQuantity` of `priceUnit` (e.g. 10 per 1 kg).
  price: z.number().nonnegative().nullable().optional(),
  priceQuantity: z.number().positive().nullable().optional(),
  priceUnit: unitSchema,
})

// Storage paths of a recipe's images. These come from our own upload endpoint
// (server-generated `<uid>/<uuid>.<ext>` paths), so we only need light shape
// validation here; the values are never used to build filesystem paths.
export const recipeImagePathSchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .regex(/^[a-zA-Z0-9/_.-]+$/, 'Invalid image path')

export const recipeInputSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  instructions: z.string().trim().max(20000).nullable().optional(),
  servings: z.number().int().positive().max(1000).nullable().optional(),
  cookingTimeMinutes: z.number().int().positive().max(10000).nullable().optional(),
  // How long leftovers take to warm up.
  reheatTimeMinutes: z.number().int().positive().max(10000).nullable().optional(),
  ingredients: z.array(ingredientSchema).max(200).default([]),
  imagePaths: z.array(recipeImagePathSchema).max(3, 'Up to 3 images allowed').default([]),
  // Link to a video of the recipe (e.g. YouTube); http(s) only, empty = none.
  videoUrl: z
    .string()
    .trim()
    .max(MAX_VIDEO_URL_LENGTH)
    .refine((v) => v === '' || isHttpUrl(v), 'Video link must be an http(s) URL')
    .transform((v) => v || null)
    .nullable()
    .optional(),
})

// Roughly how many days a product stays fresh after buying (null = keeps
// indefinitely / not specified). Capped at 10 years. Mirrors the DB check on
// `ingredients.shelf_life_days`.
export const shelfLifeDaysSchema = z.number().int().min(1).max(3650).nullable().optional()

// Snack & Treat facets of an ingredient (see `ingredients.snack_kind`): which
// chip group it appears in, how much one planned serving is and its emoji.
export const snackKindSchema = z.enum(['snack', 'treat']).nullable().optional()
export const servingQuantitySchema = z.number().positive().nullable().optional()
// How the product is sold: a pack of `packQuantity` `packUnit` (e.g. a 500 ml
// bottle), which the shopping list buys in whole; null = loose, any amount.
export const packQuantitySchema = z.number().positive().max(1000000).nullable().optional()

// Store section of an ingredient (see `ingredients.category`); the shopping
// list groups items by it. null = other / not set. Keep in sync with
// `INGREDIENT_CATEGORIES` in `app/utils/pantry.ts` and the DB check.
export const INGREDIENT_CATEGORIES = ['produce', 'meat', 'dairy', 'grains', 'cooking', 'snacks', 'household', 'frozen'] as const
export type IngredientCategory = (typeof INGREDIENT_CATEGORIES)[number]
export const ingredientCategorySchema = z.enum(INGREDIENT_CATEGORIES).nullable().optional()

export const ingredientIconSchema = z
  .string()
  .trim()
  .max(8)
  .nullable()
  .optional()
  .transform((v) => (v === '' ? null : v))

// An ingredient's name per language, as edited on the Stock page. Replaces the
// stored set; a language left empty is dropped.
export const nameTranslationsSchema = z
  .partialRecord(z.enum(LOCALE_CODES), z.string().trim().max(200).nullable())
  .transform((t) => {
    const out: NameTranslations = {}
    for (const code of LOCALE_CODES) if (t[code]) out[code] = t[code]!
    return out
  })
  .optional()

// Combined ingredient catalog (stock + price live on the ingredient row).
// Create/resolve by name and optionally set stock, price and shelf-life facets.
export const ingredientCreateSchema = z.object({
  name: z.string().trim().min(1, 'Ingredient name is required').max(200),
  translations: nameTranslationsSchema,
  stockQuantity: z.number().nonnegative().nullable().optional(),
  stockUnit: unitSchema,
  price: z.number().nonnegative().nullable().optional(),
  priceQuantity: z.number().positive().nullable().optional(),
  priceUnit: unitSchema,
  shelfLifeDays: shelfLifeDaysSchema,
  category: ingredientCategorySchema,
  snackKind: snackKindSchema,
  servingQuantity: servingQuantitySchema,
  servingUnit: unitSchema,
  icon: ingredientIconSchema,
  packQuantity: packQuantitySchema,
  packUnit: unitSchema,
})

// Partial update of an existing ingredient's stock, price and/or shelf life.
export const ingredientPatchSchema = z
  .object({
    translations: nameTranslationsSchema,
    stockQuantity: z.number().nonnegative().optional(),
    stockUnit: unitSchema,
    price: z.number().nonnegative().nullable().optional(),
    priceQuantity: z.number().positive().optional(),
    priceUnit: unitSchema,
    shelfLifeDays: shelfLifeDaysSchema,
    category: ingredientCategorySchema,
    snackKind: snackKindSchema,
    servingQuantity: servingQuantitySchema,
    servingUnit: unitSchema,
    icon: ingredientIconSchema,
    packQuantity: packQuantitySchema,
    packUnit: unitSchema,
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' })

// Manually add a shopping list item: an existing ingredient by id, or a new
// one by name (created, so buying it can update pantry stock).
export const shoppingItemCreateSchema = z.object({
  ingredientId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, 'Item name is required').max(200),
  quantity: z.number().nonnegative().nullable().optional(),
  unit: unitSchema,
})

export const shoppingItemPatchSchema = z.object({
  checked: z.boolean().optional(),
  quantity: z.number().nonnegative().nullable().optional(),
  // Move an "already at home" item to the items to buy; with `outOfStock`
  // the pantry stock is zeroed first.
  buy: z.literal(true).optional(),
  outOfStock: z.literal(true).optional(),
})

// Meal plan ---------------------------------------------------------------

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export const mealSchema = z.enum(MEALS)

// A calendar day as `YYYY-MM-DD` that also exists (rejects e.g. 2026-02-30).
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a YYYY-MM-DD date')
  .refine((s) => {
    const time = Date.parse(`${s}T00:00:00Z`)
    // Round-trip so rolled-over days (Feb 30 → Mar 2) are rejected too.
    return !Number.isNaN(time) && new Date(time).toISOString().startsWith(s)
  }, 'Invalid date')

// Longest range one request may read, clear or copy (keeps queries bounded).
export const MAX_MEAL_PLAN_DAYS = 62

export const mealPlanRangeSchema = z
  .object({ from: isoDateSchema, to: isoDateSchema })
  .refine((r) => r.from <= r.to, { message: '`from` must not be after `to`' })
  .refine((r) => daySpan(r.from, r.to) <= MAX_MEAL_PLAN_DAYS, {
    message: `Range is limited to ${MAX_MEAL_PLAN_DAYS} days`,
  })

// `mode`: `replace` (default) swaps out the recipe-generated items on the
// list; `append` adds to them, merging amounts of the same product.
const generateModeSchema = z.enum(['replace', 'append']).default('replace')

// Either an explicit list of recipes, or a meal-plan date range (every recipe
// and product entry planned between `from` and `to`, inclusive). A recipe id
// may appear more than once (e.g. the same dish planned for two dinners); its
// ingredients are then counted once per occurrence.
//
// Or the snacks & treats of a meal-plan range: the Snack & treat slot entries
// planned between `from` and `to`, limited to the picked products
// (`ingredientIds`) and recipes (`recipeIds`, e.g. a homemade cake). These are
// always added to the list, never replace it.
export const generateListSchema = z.union([
  z.object({
    recipeIds: z.array(z.string().uuid()).min(1, 'Pick at least one recipe').max(500),
    mode: generateModeSchema,
  }),
  z.object({ mealPlan: mealPlanRangeSchema, mode: generateModeSchema }),
  z.object({
    snacks: z
      .object({
        from: isoDateSchema,
        to: isoDateSchema,
        ingredientIds: z.array(z.string().uuid()).max(500).default([]),
        recipeIds: z.array(z.string().uuid()).max(500).default([]),
      })
      .refine((r) => r.from <= r.to, { message: '`from` must not be after `to`' })
      .refine((r) => daySpan(r.from, r.to) <= MAX_MEAL_PLAN_DAYS, {
        message: `Range is limited to ${MAX_MEAL_PLAN_DAYS} days`,
      })
      .refine((r) => r.ingredientIds.length + r.recipeIds.length > 0, {
        message: 'Pick at least one snack or treat',
      }),
    mode: z.literal('append').default('append'),
  }),
])

// Exactly one of `recipeId` (a saved dish), `ingredientId` (a single
// product, e.g. a snack) or `leftoverOf` (leftovers of a dish cooked earlier:
// the entry where it is cooked). `quantity`/`unit` only go with a product;
// left out, the ingredient's serving size is used. `portions` (how many people
// eat it) only goes with a dish; left out, the house default for the slot is
// used.
export const mealPlanEntryCreateSchema = z
  .object({
    date: isoDateSchema,
    meal: mealSchema,
    recipeId: z.string().uuid().optional(),
    ingredientId: z.string().uuid().optional(),
    leftoverOf: z.string().uuid().optional(),
    quantity: z.number().positive().max(100000).nullable().optional(),
    unit: unitSchema,
    portions: z.number().int().min(1).max(MAX_PORTIONS).optional(),
  })
  .refine(
    (v) => [v.recipeId, v.ingredientId, v.leftoverOf].filter((x) => x !== undefined).length === 1,
    { message: 'Pick a recipe, a product or leftovers' },
  )
  .refine((v) => v.ingredientId !== undefined || (v.quantity == null && v.unit == null), {
    message: 'Only a product entry has a quantity',
  })
  .refine((v) => v.ingredientId === undefined || v.portions === undefined, {
    message: 'Only a dish has portions',
  })

// Change an entry: move it to another day / meal slot, set how many people
// eat it, or turn it into leftovers of an earlier cooking (`leftoverOf`: that
// entry) or back into cooking (`leftoverOf: null`).
export const mealPlanEntryPatchSchema = z
  .object({
    date: isoDateSchema.optional(),
    meal: mealSchema.optional(),
    portions: z.number().int().min(1).max(MAX_PORTIONS).optional(),
    leftoverOf: z.string().uuid().nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' })

// Deleting the entry where a dish is cooked: `keep` its leftover meals (the
// earliest becomes the cooking) or `delete` them too.
export const mealPlanEntryDeleteSchema = z.object({
  leftovers: z.enum(['keep', 'delete']).default('keep'),
})

// Copy `days` days starting at `sourceFrom` onto the days starting at
// `targetFrom`, replacing whatever the target days held.
export const mealPlanCopySchema = z.object({
  sourceFrom: isoDateSchema,
  targetFrom: isoDateSchema,
  days: z.number().int().min(1).max(MAX_MEAL_PLAN_DAYS),
})

/** Whole days from `from` to `to`, both `YYYY-MM-DD` (inclusive count). */
function daySpan(from: string, to: string) {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1
}

// Ingredient price catalog -----------------------------------------------

// Currencies the app supports. Keep in sync with the client-side list in
// `app/composables/useCurrency.ts`.
export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'PLN', 'UAH'] as const

export const currencySchema = z.enum(SUPPORTED_CURRENCIES)

// House / sharing --------------------------------------------------------

const portionCountSchema = z.number().int().min(1).max(MAX_PORTIONS)
const dayPortionsSchema = z.object({
  breakfast: portionCountSchema,
  lunch: portionCountSchema,
  dinner: portionCountSchema,
})
// Who usually eats which meal, Mon–Fri and at the weekend.
export const mealPortionsSchema = z.object({ weekday: dayPortionsSchema, weekend: dayPortionsSchema })

export const houseRoleSchema = z.enum(['owner', 'viewer'])

export const houseNameSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
})

// Patch payload for a house: either a rename, a currency change, or both.
export const housePatchSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100).optional(),
    currency: currencySchema.optional(),
    mealPortions: mealPortionsSchema.optional(),
  })
  .refine((v) => v.name !== undefined || v.currency !== undefined || v.mealPortions !== undefined, {
    message: 'Nothing to update',
  })

export const setActiveHouseSchema = z.object({
  houseId: z.string().uuid(),
})

export const createInviteSchema = z.object({
  role: houseRoleSchema,
})

export const acceptInviteSchema = z.object({
  // Invite tokens are opaque random strings we generate server-side.
  token: z.string().trim().min(1).max(200),
})

export const updateMemberRoleSchema = z.object({
  role: houseRoleSchema,
})

export type Ingredient = z.infer<typeof ingredientSchema>
