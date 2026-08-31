import type { ReceiptItem } from './schemas'
import { receiptItemSchema } from './schemas'

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

const PROMPT = `You are a grocery receipt parser. Look at this photo of a store receipt
and extract the food/grocery products purchased. For each product return:
- name: a short, human-friendly product name (e.g. "Milk", "Bananas"), not the raw receipt code
- quantity: the number of units purchased as a number (default 1 if unclear)
- unit: the unit if present (e.g. "kg", "l", "pack"), otherwise null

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
              unit: { type: 'STRING', nullable: true },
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

  // Validate every item the model returned before trusting it downstream.
  const parsed = receiptItemSchema.array().safeParse(raw)
  if (!parsed.success) return []
  return parsed.data
}
