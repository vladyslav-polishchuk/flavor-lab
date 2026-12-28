import { LOCALES } from './shared/utils/locales'

export default defineNuxtConfig({
  compatibilityDate: '2026-08-01',
  devtools: { enabled: true },

  modules: ['@nuxt/eslint', '@nuxtjs/supabase', '@nuxtjs/tailwindcss', '@nuxtjs/i18n'],

  css: ['~/assets/css/main.css'],

  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'en',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'flavor-lab-locale',
      redirectOn: 'root',
    },
    locales: LOCALES.map((l) => ({ ...l, file: `${l.code}.json` })),
  },

  ssr: false,

  nitro: {
    typescript: {
      // Unit tests exercise server and shared code, so they are type-checked
      // (and get editor support) with the server's types and aliases.
      tsConfig: {
        include: ['../test/unit/**/*'],
        compilerOptions: { types: ['node'] },
      },
    },
  },

  supabase: {
    types: '~~/shared/types/database.types.ts',
    redirectOptions: {
      login: '/login',
      callback: '/confirm',
      // `/invite/*` is public so a logged-out person can see what they're being
      // invited to; the page itself prompts them to sign in before joining.
      exclude: ['/login', '/confirm', '/invite/*'],
    },
  },

  app: {
    head: {
      title: 'Flavor Lab',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content: 'Recipes, meal plans, pantry stock and smart shopping lists.',
        },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    },
  },
})
