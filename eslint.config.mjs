// @ts-check
import vueI18n from '@intlify/eslint-plugin-vue-i18n'
import vitest from '@vitest/eslint-plugin'
import prettier from 'eslint-config-prettier/flat'
import tseslint from 'typescript-eslint'
import withNuxt from './.nuxt/eslint.config.mjs'

// `withNuxt` comes from the @nuxt/eslint module: it already knows about Vue,
// TypeScript and Nuxt's auto-imports. Formatting is left entirely to Prettier,
// so `eslint-config-prettier` goes last to switch off any rule that would fight it.
export default withNuxt(
  { name: 'flavor-lab/ignores', ignores: ['shared/types/database.types.ts'] },
  {
    name: 'flavor-lab/general',
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
      // Big files hide bugs. A nudge to split them, not a hard rule.
      'max-lines': ['warn', { max: 500, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    name: 'flavor-lab/typescript',
    files: ['**/*.ts', '**/*.vue'],
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['vitest.config.ts'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      ...tseslint.configs.recommendedTypeCheckedOnly.at(-1)?.rules,
      // Warnings, not errors, until the existing `any`s are replaced with the
      // generated `Database` types; `--max-warnings` keeps the count from growing.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      '@typescript-eslint/no-unsafe-assignment': 'warn',
      '@typescript-eslint/no-unsafe-call': 'warn',
      '@typescript-eslint/no-unsafe-member-access': 'warn',
      '@typescript-eslint/no-unsafe-return': 'warn',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      // `||` on a string deliberately treats '' as missing (e.g. a blank unit
      // means "pieces"); the bug worth catching is a 0 swallowed by `||`.
      '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        { ignorePrimitives: { string: true } },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
    },
  },
  {
    name: 'flavor-lab/vue',
    files: ['**/*.vue'],
    rules: {
      'vue/block-order': ['error', { order: ['script', 'template', 'style'] }],
      'vue/component-api-style': ['error', ['script-setup']],
      'vue/define-macros-order': ['error', { order: ['defineProps', 'defineEmits'] }],
      'vue/no-unused-refs': 'error',
      'vue/no-useless-v-bind': 'error',
      'vue/prefer-true-attribute-shorthand': 'error',
    },
  },
  {
    name: 'flavor-lab/tests',
    files: ['test/**/*.ts'],
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      'vitest/no-disabled-tests': 'error',
    },
  },
  ...i18nConfig(),
  prettier,
)

// Checks translations against `i18n/locales/*.json`: every key used in code
// must exist (in every locale), and template text must go through `t()`.
function i18nConfig() {
  const [base, json] = vueI18n.configs.recommended
  const LOCALE_FILES = ['i18n/locales/*.json']
  return [
    {
      ...base,
      name: 'flavor-lab/i18n/setup',
      settings: {
        'vue-i18n': {
          localeDir: './i18n/locales/*.json',
          messageSyntaxVersion: '^11.0.0',
        },
      },
    },
    { ...json, name: 'flavor-lab/i18n/locale-parser', files: LOCALE_FILES },
    {
      name: 'flavor-lab/i18n/code',
      files: ['**/*.ts', '**/*.vue'],
      rules: {
        '@intlify/vue-i18n/no-missing-keys': 'error',
        // Icons, arrows and punctuation (anything without a letter) may stay
        // in templates; words must be translated.
        '@intlify/vue-i18n/no-raw-text': ['error', { ignorePattern: '^[^\\p{L}]*$' }],
        '@intlify/vue-i18n/no-deprecated-tc': 'error',
        '@intlify/vue-i18n/no-v-html': 'error',
      },
    },
    {
      name: 'flavor-lab/i18n/locales',
      files: LOCALE_FILES,
      rules: {
        '@intlify/vue-i18n/no-missing-keys-in-other-locales': 'error',
        '@intlify/vue-i18n/no-duplicate-keys-in-locale': 'error',
        '@intlify/vue-i18n/no-html-messages': 'error',
        '@intlify/vue-i18n/valid-message-syntax': 'error',
        '@intlify/vue-i18n/no-unused-keys': [
          'error',
          {
            extensions: ['.ts', '.vue'],
            // Keys looked up dynamically, e.g. t(`units.${code}`).
            ignores: [
              '/^units\\./',
              '/^categories\\./',
              '/^mealPlan\\.meals\\./',
              '/^pantry\\.(period|duration|snackKinds)\\./',
              '/^house\\.(weekday|weekend)$/',
            ],
          },
        ],
      },
    },
  ]
}
