<script setup lang="ts">
const { data: recipes } = await useFetch('/api/recipes', { default: () => [] })
const { data: stock } = await useFetch('/api/stock', { default: () => [] })
const { data: shopping } = await useFetch('/api/shopping-list', { default: () => [] })

const stats = computed(() => [
  { label: 'Recipes', value: recipes.value.length, to: '/recipes', icon: '📖' },
  { label: 'Pantry items', value: stock.value.length, to: '/pantry', icon: '🥫' },
  {
    label: 'To buy',
    value: shopping.value.filter((i: any) => !i.checked).length,
    to: '/shopping-list',
    icon: '🛒',
  },
])
</script>

<template>
  <div class="space-y-8">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Welcome back 👋</h1>
      <p class="mt-1 text-slate-500">Here's a quick look at your kitchen.</p>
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

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <NuxtLink to="/scan" class="card flex items-center gap-4 transition hover:shadow-md">
        <span class="text-4xl">📸</span>
        <div>
          <h2 class="font-semibold text-slate-900">Scan a receipt</h2>
          <p class="text-sm text-slate-500">Snap a grocery receipt to auto-refill your pantry.</p>
        </div>
      </NuxtLink>
      <NuxtLink to="/recipes/new" class="card flex items-center gap-4 transition hover:shadow-md">
        <span class="text-4xl">➕</span>
        <div>
          <h2 class="font-semibold text-slate-900">Add a recipe</h2>
          <p class="text-sm text-slate-500">Save a favorite with its ingredient list.</p>
        </div>
      </NuxtLink>
    </div>
  </div>
</template>
