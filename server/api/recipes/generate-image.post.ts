import { getClient, requireUser } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { generateRecipeImage } from '../../utils/gemini'
import { generateImageSchema } from '../../utils/schemas'

// Maps model image mime types to safe file extensions. Anything unexpected
// falls back to png.
const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

// Generates a single recipe image from title + description and stores it in the
// user's `generated/` subfolder so the client can tell generated images apart
// from uploaded ones (used to enforce one generated image per recipe).
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  // Generating images is part of editing a recipe, so viewers can't.
  await requireOwnerHouse(event)
  const client = await getClient(event)

  // Validate all external input before touching the model or storage.
  const body = generateImageSchema.parse(await readBody(event))

  const { base64, mimeType } = await generateRecipeImage(body.title, body.description)
  const ext = EXT_BY_MIME[mimeType] ?? 'png'
  const buffer = Buffer.from(base64, 'base64')

  // Storage path is fully server-generated (uid + random uuid); no user input
  // is ever used to build the path, avoiding path traversal.
  const storagePath = `${user.id}/generated/${crypto.randomUUID()}.${ext}`

  const { error: uploadError } = await client.storage
    .from('recipe-images')
    .upload(storagePath, buffer, { contentType: mimeType, upsert: false })
  if (uploadError) {
    throw createError({ statusCode: 500, statusMessage: uploadError.message })
  }

  const { data } = client.storage.from('recipe-images').getPublicUrl(storagePath)

  return { path: storagePath, url: data.publicUrl }
})
