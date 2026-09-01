import { z } from 'zod'
import type { ReceiptItem } from './schemas'
import { UNIT_CODES, normalizeUnit } from './units'

// Lenient shape for AI output: units arrive as free-form text and are then
// normalized onto the canonical codes (unknown units become null).
const rawReceiptItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  quantity: z.number().nonnegative().nullable().optional(),
  unit: z.string().trim().max(50).nullable().optional(),
})

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

const PROMPT = `You are a grocery receipt parser. Look at this photo of a store receipt
and extract the food/grocery products purchased. For each product return:
- name: a short, human-friendly product name (e.g. "Milk", "Bananas"), not the raw receipt code
- quantity: the number of units purchased as a number (default 1 if unclear)
- unit: one of "g", "kg", "ml", "l", "pieces", "tsp", "tbsp" if it applies, otherwise null

Ignore totals, taxes, discounts, store info, payment lines and anything that is not a purchased product.
Return ONLY the structured data.`

interface GeminiPart {
  text?: string
  inlineData?: { mimeType: string; data: string }
}

/**
 * Sends a receipt image to Gemini and returns the parsed product list.
 * The API key is read from server runtime config and never leaves the server.
 */
export async function parseReceiptImage(
  base64Image: string,
  mimeType: string,
): Promise<ReceiptItem[]> {
  const config = useRuntimeConfig()
  const apiKey = config.geminiApiKey
  const model = config.geminiModel || 'gemini-2.5-flash'

  if (!apiKey) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Gemini API key is not configured (set NUXT_GEMINI_API_KEY).',
    })
  }

  // Always HTTPS; the key is passed via header rather than the query string.
  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`

  const response = await $fetch<{
    candidates?: Array<{ content?: { parts?: GeminiPart[] } }>
  }>(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: {
      contents: [
        {
          parts: [
            { text: PROMPT },
            { inlineData: { mimeType, data: base64Image } },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              quantity: { type: 'NUMBER' },
              unit: { type: 'STRING', nullable: true, enum: [...UNIT_CODES] },
            },
            required: ['name'],
          },
        },
      },
    },
  })

  const text = response.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) return []

  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw createError({ statusCode: 502, statusMessage: 'AI returned malformed data.' })
  }

  // Validate every item the model returned before trusting it downstream, then
  // coerce free-form units onto the canonical codes.
  const parsed = rawReceiptItemSchema.array().safeParse(raw)
  if (!parsed.success) return []
  return parsed.data.map((item) => ({
    name: item.name,
    quantity: item.quantity ?? null,
    unit: normalizeUnit(item.unit),
  }))
}

/**
 * Generates a single food-photography style image for a recipe from its title
 * and description using an image-capable Gemini model. Returns the raw image
 * bytes (base64) plus their mime type. The API key is read from server runtime
 * config and never leaves the server.
 */
export async function generateRecipeImage(
  title: string,
  description: string,
): Promise<{ base64: string; mimeType: string }> {
  const config = useRuntimeConfig()
  const apiKey = config.geminiApiKey
  const model = config.geminiImageModel || 'gemini-2.5-flash-image'

  if (!apiKey) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Gemini API key is not configured (set NUXT_GEMINI_API_KEY).',
    })
  }

  const prompt = `Generate a photorealistic, appetizing food photograph of the following dish.
Title: ${title}
Description: ${description}
Style: professional food photography, natural lighting, shallow depth of field,
plated on a clean surface, no text, no watermarks, no people.`

  // Always HTTPS; the key is passed via header rather than the query string.
  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`

  const response = await $fetch<{
    candidates?: Array<{ content?: { parts?: GeminiPart[] } }>
  }>(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['IMAGE'],
      },
    },
  })

  const parts = response.candidates?.[0]?.content?.parts ?? []
  const imagePart = parts.find((p) => p.inlineData?.data)
  if (!imagePart?.inlineData?.data) {
    throw createError({ statusCode: 502, statusMessage: 'AI did not return an image.' })
  }

  return {
    base64: imagePart.inlineData.data,
    mimeType: imagePart.inlineData.mimeType || 'image/png',
  }
}
