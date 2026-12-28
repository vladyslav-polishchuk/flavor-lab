import type { H3Event } from 'h3'

export function requireRouterParam(event: H3Event, name: string): string {
  const value = getRouterParam(event, name)
  if (!value) {
    throw createError({ statusCode: 400, statusMessage: `Missing route parameter: ${name}` })
  }
  return value
}
