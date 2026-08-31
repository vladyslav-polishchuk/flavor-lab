import { getClient, requireUser } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { parseReceiptImage } from '../../utils/gemini'

const MAX_BYTES = 8 * 1024 * 1024 // 8 MB
const ALLOWED: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  // Scanning refills the pantry, so it's an owner-only action.
  const house = await requireOwnerHouse(event)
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
    .from('receipts')
    .upload(storagePath, file.data, { contentType: mimeType, upsert: false })
  if (uploadError) {
    throw createError({ statusCode: 500, statusMessage: uploadError.message })
  }

  const items = await parseReceiptImage(file.data.toString('base64'), mimeType)

  // Keep an audit trail of the scan.
  const { error: recError } = await client.from('receipts').insert({
    house_id: house.id,
    image_path: storagePath,
    parsed_json: items,
  })
  if (recError) throw createError({ statusCode: 500, statusMessage: recError.message })

  return { items, imagePath: storagePath }
})
