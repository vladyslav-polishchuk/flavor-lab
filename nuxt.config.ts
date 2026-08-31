// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-08-01',
  devtools: { enabled: true },

  modules: ['@nuxtjs/supabase', '@nuxtjs/tailwindcss', '@nuxtjs/i18n'],

  css: ['~/assets/css/main.css'],

  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'en',
    // Persist the visitor's choice and fall back to the browser language on
    // the very first visit.
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'flavor-lab-locale',
      redirectOn: 'root',
    },
    locales: [
      { code: 'en', name: 'English', language: 'en-US', file: 'en.json' },
      { code: 'uk', name: 'Українська', language: 'uk-UA', file: 'uk.json' },
      { code: 'ru', name: 'Русский', language: 'ru-RU', file: 'ru.json' },
      { code: 'pl', name: 'Polski', language: 'pl-PL', file: 'pl.json' },
    ],
  },

  // This app is a client-rendered SPA. We only use Nitro server routes for the
  // AI proxy and authenticated data access, never full server-side rendering.
  ssr: false,

  supabase: {
    // Routes that do NOT require authentication. Everything else is protected
    // by the module's redirect middleware and bounces to `/login`.
    redirectOptions: {
      login: '/login',
      callback: '/confirm',
      // `/invite/*` is public so a logged-out person can see what they're being
      // invited to; the page itself prompts them to sign in before joining.
      exclude: ['/login', '/confirm', '/invite/*'],
    },
  },

  runtimeConfig: {
    // Server-only secrets. Populated from NUXT_GEMINI_API_KEY / NUXT_GEMINI_MODEL.
    // Never exposed to the client because they live outside `public`.
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    geminiImageModel: 'gemini-2.5-flash-image',
  },

  app: {
    head: {
      title: 'Flavor Lab',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Recipes, pantry stock and AI receipt scanning.' },
      ],
    },
  },
})
