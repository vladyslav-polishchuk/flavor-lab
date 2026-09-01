<script setup lang="ts">
const { t } = useI18n()
const { canEdit } = useHouse()

const { data: recipes } = await useFetch('/api/recipes', { default: () => [] })
const { data: ingredients } = await useFetch('/api/ingredients', { default: () => [] })
const { data: shopping } = await useFetch('/api/shopping-list', { default: () => [] })

// Only ingredients actually on hand count as "pantry items".
const stockedCount = computed(
  () => ingredients.value.filter((i: any) => Number(i.stockQuantity) > 0).length,
)

const stats = computed(() => [
  { label: t('dashboard.statRecipes'), value: recipes.value.length, to: '/recipes', icon: '📖' },
  { label: t('dashboard.statPantryItems'), value: stockedCount.value, to: '/pantry', icon: '🥫' },
  {
    label: t('dashboard.statToBuy'),
    value: shopping.value.filter((i: any) => !i.checked).length,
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
      <NuxtLink v-for="s in stats" :key="s.label" :to="s.to" class="card transition hover:shadow-md">
        <div class="flex items-center justify-between">
          <span class="text-3xl">{{ s.icon }}</span>
          <span class="text-3xl font-bold text-slate-900">{{ s.value }}</span>
        </div>
        <p class="mt-2 text-sm font-medium text-slate-500">{{ s.label }}</p>
      </NuxtLink>
    </div>

    <div v-if="canEdit" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <NuxtLink to="/scan" class="card flex items-center gap-4 transition hover:shadow-md">
        <span class="text-4xl">📸</span>
        <div>
          <h2 class="font-semibold text-slate-900">{{ t('dashboard.scanCardTitle') }}</h2>
          <p class="text-sm text-slate-500">{{ t('dashboard.scanCardDesc') }}</p>
        </div>
      </NuxtLink>
      <NuxtLink to="/recipes/new" class="card flex items-center gap-4 transition hover:shadow-md">
        <span class="text-4xl">➕</span>
        <div>
          <h2 class="font-semibold text-slate-900">{{ t('dashboard.addRecipeTitle') }}</h2>
          <p class="text-sm text-slate-500">{{ t('dashboard.addRecipeDesc') }}</p>
        </div>
      </NuxtLink>
    </div>
  </div>
</template>
