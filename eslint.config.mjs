// @ts-check
import prettier from 'eslint-config-prettier/flat'
import withNuxt from './.nuxt/eslint.config.mjs'

// `withNuxt` comes from the @nuxt/eslint module: it already knows about Vue,
// TypeScript and Nuxt's auto-imports. Formatting is left entirely to Prettier,
// so `eslint-config-prettier` goes last to switch off any rule that would fight it.
export default withNuxt(
  {
    name: 'flavor-lab/general',
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
    },
  },
  {
    name: 'flavor-lab/typescript',
    files: ['**/*.ts', '**/*.vue'],
    rules: {
      // Most `any`s are untyped Supabase rows (no generated `Database` types
      // yet). Surface them as warnings so they get paid down over time.
      '@typescript-eslint/no-explicit-any': 'warn',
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
  prettier,
)
