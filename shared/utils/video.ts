// Shared by the app and the server: a recipe's video link (usually YouTube).

export const MAX_VIDEO_URL_LENGTH = 500

/** True for an absolute http(s) URL, the only kind a recipe video may be. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/

/**
 * The YouTube video id in a watch, short, embed or youtu.be link, or null when
 * the URL isn't a YouTube video (the page then shows a plain link instead).
 */
export function youtubeVideoId(value: string | null | undefined): string | null {
  if (!value) return null
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '')
  let id: string | null = null
  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1] ?? null
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [, first, second] = url.pathname.split('/')
    if (first === 'watch') id = url.searchParams.get('v')
    else if (first === 'shorts' || first === 'embed' || first === 'live') id = second ?? null
  }
  return id && YOUTUBE_ID.test(id) ? id : null
}
