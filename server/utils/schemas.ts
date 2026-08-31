import { z } from 'zod'

// Reusable primitives -------------------------------------------------------

export const ingredientSchema = z.object({
  name: z.string().trim().min(1, 'Ingredient name is required').max(200),
  quantity: z.number().nonnegative().nullable().optional(),
  unit: z.string().trim().max(50).nullable().optional(),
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
  ingredients: z.array(ingredientSchema).max(200).default([]),
  imagePaths: z.array(recipeImagePathSchema).max(3, 'Up to 3 images allowed').default([]),
})

export const generateImageSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().min(1, 'Add a description first').max(2000),
})

export const stockInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  quantity: z.number().nonnegative().default(0),
  unit: z.string().trim().max(50).nullable().optional(),
})

export const stockUpdateSchema = z.object({
  quantity: z.number().nonnegative(),
  unit: z.string().trim().max(50).nullable().optional(),
})

export const generateListSchema = z.object({
  recipeIds: z.array(z.string().uuid()).min(1, 'Pick at least one recipe'),
})

export const shoppingItemPatchSchema = z.object({
  checked: z.boolean().optional(),
  quantity: z.number().nonnegative().nullable().optional(),
})

// Parsed receipt items coming back from the AI / confirmed by the user.
export const receiptItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  quantity: z.number().nonnegative().nullable().optional(),
  unit: z.string().trim().max(50).nullable().optional(),
})

export const confirmReceiptSchema = z.object({
  items: z.array(receiptItemSchema).min(1).max(200),
})

// House / sharing --------------------------------------------------------

export const houseRoleSchema = z.enum(['owner', 'viewer'])

export const houseNameSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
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
