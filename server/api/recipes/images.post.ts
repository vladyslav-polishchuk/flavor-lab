import { getClient, requireUser } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'

const MAX_BYTES = 8 * 1024 * 1024 // 8 MB
const ALLOWED: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
}

// Uploads a single recipe image and returns its storage path + public URL.
// The client uploads images here first, then submits the returned paths as
// part of the recipe payload (works for both create and edit flows).
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  // Uploading images is part of creating/editing a recipe, so viewers can't.
  await requireOwnerHouse(event)
  const client = await getClient(event)

  const form = await readMultipartFormData(event)
  const file = form?.find((part) => part.name === 'image' && part.filename)

  if (!file || !file.data) {
    throw createError({ statusCode: 400, statusMessage: 'No image uploaded.' })
  }

  const mimeType = file.type ?? ''
  const ext = ALLOWED[mimeType]
  // Reject anything that is not an explicitly allowed image type.
  if (!ext) {
    throw createError({ statusCode: 415, statusMessage: 'Unsupported image type.' })
  }
  if (file.data.length > MAX_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'Image is too large (max 8MB).' })
  }

  // Storage path is fully server-generated (uid + random uuid); the user's
  // original filename is never used in the path to avoid path traversal.
  const storagePath = `${user.id}/${crypto.randomUUID()}.${ext}`

  const { error: uploadError } = await client.storage
    .from('recipe-images')
    .upload(storagePath, file.data, { contentType: mimeType, upsert: false })
  if (uploadError) {
    throw createError({ statusCode: 500, statusMessage: uploadError.message })
  }

  const { data } = client.storage.from('recipe-images').getPublicUrl(storagePath)

  return { path: storagePath, url: data.publicUrl }
})
