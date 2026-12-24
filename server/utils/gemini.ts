const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

interface GeminiPart {
  text?: string
  inlineData?: { mimeType: string; data: string }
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

/** Whether a Gemini API key is configured (AI features are skipped without one). */
export function geminiConfigured(): boolean {
  return !!useRuntimeConfig().geminiApiKey
}

/**
 * Ask the text model for JSON matching `responseSchema` (Gemini's OpenAPI
 * subset) and return it parsed. The caller still validates the shape: the
 * schema guides the model, it doesn't guarantee the answer.
 */
export async function generateJson(prompt: string, responseSchema: Record<string, unknown>): Promise<unknown> {
  const config = useRuntimeConfig()
  if (!config.geminiApiKey) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Gemini API key is not configured (set NUXT_GEMINI_API_KEY).',
    })
  }
  const model = config.geminiModel || 'gemini-2.5-flash'
  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`

  const response = await $fetch<{
    candidates?: Array<{ content?: { parts?: GeminiPart[] } }>
  }>(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': config.geminiApiKey,
    },
    body: {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        temperature: 0,
      },
    },
    timeout: 30_000,
  })

  const text = (response.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
  try {
    return JSON.parse(text)
  } catch {
    throw createError({ statusCode: 502, statusMessage: 'AI returned invalid JSON.' })
  }
}
