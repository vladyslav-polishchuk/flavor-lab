<script setup lang="ts">
import { SNACK_KIND_ICONS } from '~/utils/pantry'

const { t } = useI18n()
const { ingredientName } = useIngredientName()
const { unitLabel } = useUnits()

const { data: recipes } = await useFetch('/api/recipes', { default: () => [] })
const { data: ingredients } = await useFetch('/api/ingredients', { default: () => [] })
const { data: shopping } = await useFetch('/api/shopping-list', { default: () => [] })

// Today's menu, straight from the meal plan.
const today = toIsoDate(new Date())
const { data: todayEntries } = await useFetch('/api/meal-plan', {
  query: { from: today, to: today },
  default: () => [],
})
const todayMeals = computed(() =>
  (['breakfast', 'lunch', 'dinner', 'snack'] as const).map((meal) => ({
    meal,
    icon: { breakfast: '🍳', lunch: '🍲', dinner: '🍝', snack: '🍎' }[meal],
    dishes: (todayEntries.value as any[])
      .filter((e) => e.meal === meal)
      .sort((a, b) => a.position - b.position),
  })),
)
const hasTodayPlan = computed(() => todayEntries.value.length > 0)

const productIcon = (ing: { icon: string | null; snackKind: 'snack' | 'treat' | null }) =>
  ing.icon || (ing.snackKind ? SNACK_KIND_ICONS[ing.snackKind] : '🛒')

// Only ingredients actually on hand count as "pantry items".
const stockedCount = computed(
  () => ingredients.value.filter((i: any) => Number(i.stockQuantity) > 0).length,
)

const stats = computed(() => [
  { label: t('dashboard.statRecipes'), value: recipes.value.length, to: '/recipes', icon: '📖' },
  { label: t('dashboard.statPantryItems'), value: stockedCount.value, to: '/pantry', icon: '🥫' },
  {
    label: t('dashboard.statToBuy'),
    value: shopping.value.filter((i: any) => !i.checked && !i.covered).length,
    to: '/shopping-list',
    icon: '🛒',
  },
])
</script>

<template>
  <div class="space-y-8">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">{{ t('dashboard.welcome') }}</h1>
      <p class="mt-1 text-slate-500">{{ t('dashboard.subtitle') }}</p>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <NuxtLink
        v-for="s in stats"
        :key="s.label"
        :to="s.to"
        class="card transition hover:shadow-md"
      >
        <div class="flex items-center justify-between">
          <span class="text-3xl">{{ s.icon }}</span>
          <span class="text-3xl font-bold text-slate-900">{{ s.value }}</span>
        </div>
        <p class="mt-2 text-sm font-medium text-slate-500">{{ s.label }}</p>
      </NuxtLink>
    </div>

    <div class="card space-y-4">
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-semibold text-slate-900">🗓 {{ t('dashboard.todayMenu') }}</h2>
        <NuxtLink
          to="/meal-plan"
          class="text-sm font-medium text-emerald-700 hover:text-emerald-800"
        >
          {{ hasTodayPlan ? t('dashboard.openPlan') : t('dashboard.planMenu') }}
        </NuxtLink>
      </div>
      <p v-if="!hasTodayPlan" class="text-sm text-slate-500">{{ t('dashboard.nothingPlanned') }}</p>
      <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="m in todayMeals" :key="m.meal" class="rounded-xl bg-slate-50 p-3">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {{ m.icon }} {{ t(`mealPlan.meals.${m.meal}`) }}
          </p>
          <ul v-if="m.dishes.length" class="mt-2 space-y-2">
            <li v-for="d in m.dishes" :key="d.id" class="flex items-center gap-2 text-sm">
              <img
                v-if="d.recipe?.imageUrl"
                :src="d.recipe.imageUrl"
                alt=""
                class="h-9 w-9 shrink-0 rounded-md object-cover"
              />
              <span
                v-else
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white"
              >
                {{ d.recipe ? '🍽' : productIcon(d.ingredient) }}
              </span>
              <span v-if="d.recipe" class="min-w-0 leading-tight">
                <NuxtLink
                  :to="`/recipes/${d.recipe.id}`"
                  class="line-clamp-2 font-medium text-slate-800 hover:text-emerald-700"
                >
                  {{ d.recipe.title }}
                </NuxtLink>
                <span class="block text-xs text-slate-400">
                  {{
                    d.leftoverOf
                      ? `♨️ ${t('mealPlan.leftoversWarmUp')}`
                      : `🔥 ${t('mealPlan.cookHere')}`
                  }}
                </span>
              </span>
              <span v-else-if="d.ingredient" class="line-clamp-2 text-slate-800">
                {{ ingredientName(d.ingredient) }}
                <span v-if="d.quantity !== null" class="text-xs text-slate-400">
                  · {{ d.quantity }} {{ unitLabel(d.unit) }}
                </span>
              </span>
            </li>
          </ul>
          <p v-else class="mt-2 text-sm text-slate-300">—</p>
        </div>
      </div>
    </div>
  </div>
</template>
