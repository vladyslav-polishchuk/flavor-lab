import { z } from 'zod'
import { UNIT_CODES } from './units'

// Reusable primitives -------------------------------------------------------

// Units are restricted to the fixed, canonical set (see `server/utils/units.ts`).
export const unitSchema = z.enum(UNIT_CODES).nullable().optional()

export const ingredientSchema = z.object({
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
  ingredients: z.array(ingredientSchema).max(200).default([]),
  imagePaths: z.array(recipeImagePathSchema).max(3, 'Up to 3 images allowed').default([]),
})

export const generateImageSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().min(1, 'Add a description first').max(2000),
})

// Combined ingredient catalog (stock + price live on the ingredient row).
// Create/resolve by name and optionally set stock and/or price facets.
export const ingredientCreateSchema = z.object({
  name: z.string().trim().min(1, 'Ingredient name is required').max(200),
  stockQuantity: z.number().nonnegative().nullable().optional(),
  stockUnit: unitSchema,
  price: z.number().nonnegative().nullable().optional(),
  priceQuantity: z.number().positive().nullable().optional(),
  priceUnit: unitSchema,
})

// Partial update of an existing ingredient's stock and/or price facets.
export const ingredientPatchSchema = z
  .object({
    stockQuantity: z.number().nonnegative().optional(),
    stockUnit: unitSchema,
    price: z.number().nonnegative().nullable().optional(),
    priceQuantity: z.number().positive().optional(),
    priceUnit: unitSchema,
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' })

// A recipe id may appear more than once (e.g. the same dish planned for two
// dinners); its ingredients are then counted once per occurrence.
export const generateListSchema = z.object({
  recipeIds: z.array(z.string().uuid()).min(1, 'Pick at least one recipe').max(500),
})

// Manually add a shopping list item by name. The name is resolved to (or
// creates) a house-scoped ingredient so buying it can update pantry stock.
export const shoppingItemCreateSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required').max(200),
  quantity: z.number().nonnegative().nullable().optional(),
  unit: unitSchema,
})

export const shoppingItemPatchSchema = z.object({
  checked: z.boolean().optional(),
  quantity: z.number().nonnegative().nullable().optional(),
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

export const mealPlanNoteSchema = z.string().trim().min(1, 'Note is required').max(200)

// Exactly one of `recipeId` (a saved dish) or `note` (free text).
export const mealPlanEntryCreateSchema = z
  .object({
    date: isoDateSchema,
    meal: mealSchema,
    recipeId: z.string().uuid().optional(),
    note: mealPlanNoteSchema.optional(),
  })
  .refine((v) => (v.recipeId === undefined) !== (v.note === undefined), {
    message: 'Pick a recipe or write a note',
  })

// Move an entry to another day / meal slot.
export const mealPlanEntryPatchSchema = z
  .object({ date: isoDateSchema.optional(), meal: mealSchema.optional() })
  .refine((v) => v.date !== undefined || v.meal !== undefined, { message: 'Nothing to update' })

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

// Parsed receipt items coming back from the AI / confirmed by the user.
export const receiptItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  quantity: z.number().nonnegative().nullable().optional(),
  unit: unitSchema,
})

export const confirmReceiptSchema = z.object({
  items: z.array(receiptItemSchema).min(1).max(200),
})

// Ingredient price catalog -----------------------------------------------

// Currencies the app supports. Keep in sync with the client-side list in
// `app/composables/useCurrency.ts`.
export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'PLN', 'UAH'] as const

export const currencySchema = z.enum(SUPPORTED_CURRENCIES)

// House / sharing --------------------------------------------------------

export const houseRoleSchema = z.enum(['owner', 'viewer'])

export const houseNameSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
})

// Patch payload for a house: either a rename, a currency change, or both.
export const housePatchSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100).optional(),
    currency: currencySchema.optional(),
  })
  .refine((v) => v.name !== undefined || v.currency !== undefined, {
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
export type ReceiptItem = z.infer<typeof receiptItemSchema>
