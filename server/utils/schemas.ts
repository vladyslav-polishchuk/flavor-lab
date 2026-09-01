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

export const generateListSchema = z.object({
  recipeIds: z.array(z.string().uuid()).min(1, 'Pick at least one recipe'),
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
