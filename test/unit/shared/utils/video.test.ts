import { describe, expect, it } from 'vitest'
import { isHttpUrl, youtubeVideoId } from '#shared/utils/video'

describe('isHttpUrl', () => {
  it.each(['https://example.com/video', 'http://example.com'])('accepts %s', (url) => {
    expect(isHttpUrl(url)).toBe(true)
  })

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com', '/videos/1', 'video'])(
    'rejects %s',
    (url) => {
      expect(isHttpUrl(url)).toBe(false)
    },
  )
})

describe('youtubeVideoId', () => {
  const ID = 'dQw4w9WgXcQ'

  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://m.youtube.com/watch?v=${ID}&t=42`,
    `https://music.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
  ])('finds the video in %s', (url) => {
    expect(youtubeVideoId(url)).toBe(ID)
  })

  it.each([
    'https://vimeo.com/123456',
    'https://www.youtube.com/@somechannel',
    'https://www.youtube.com/watch?v=too-short',
    'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
    'not a url',
    '',
    null,
  ])('finds no video in %s', (url) => {
    expect(youtubeVideoId(url)).toBeNull()
  })
})
