<script setup lang="ts">
const { t } = useI18n()
const { canEdit } = useHouse()
const { formatAmount } = useCurrency()
const { data: recipes, pending, refresh } = await useFetch('/api/recipes', { default: () => [] })

async function remove(id: string) {
  if (!confirm(t('recipes.confirmDelete'))) return
  await $fetch(`/api/recipes/${id}`, { method: 'DELETE' })
  await refresh()
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold text-slate-900">{{ t('recipes.title') }}</h1>
      <NuxtLink v-if="canEdit" to="/recipes/new" class="btn-primary">{{ t('recipes.newRecipe') }}</NuxtLink>
    </div>

    <p v-if="pending" class="text-slate-500">{{ t('common.loading') }}</p>

    <div v-else-if="recipes.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">📖</div>
      <p class="mt-2">{{ t('recipes.empty') }}</p>
    </div>

    <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div v-for="r in recipes" :key="r.id" class="card flex flex-col justify-between">
        <div>
          <NuxtLink v-if="r.imageUrls?.length" :to="`/recipes/${r.id}`" class="block">
            <div class="mb-3 flex gap-2">
              <img
                v-for="(url, index) in r.imageUrls"
                :key="index"
                :src="url"
                alt=""
                class="h-40 flex-1 rounded-lg object-cover"
                :class="{ 'max-w-[33%]': r.imageUrls.length > 1 }"
              />
            </div>
          </NuxtLink>
          <NuxtLink :to="`/recipes/${r.id}`" class="text-lg font-semibold text-slate-900 hover:text-emerald-700">
            {{ r.title }}
          </NuxtLink>
          <p v-if="r.description" class="mt-1 text-sm text-slate-500">{{ r.description }}</p>
          <p v-else class="mt-1 text-sm italic text-slate-300">{{ t('recipes.noDescription') }}</p>
          <p v-if="r.estimatedCost !== null && r.estimatedCost !== undefined" class="mt-2 text-sm font-semibold text-emerald-700">
            {{ r.costIsPartial ? t('recipes.estimatedCostApprox', { amount: formatAmount(r.estimatedCost) }) : t('recipes.estimatedCost', { amount: formatAmount(r.estimatedCost) }) }}
          </p>
        </div>
        <div class="mt-4 flex items-center justify-between">
          <span class="text-xs text-slate-400">
            {{ t('recipes.ingredientsCount', { count: r.ingredientCount }) }}<template v-if="r.servings"> · {{ t('recipes.serves', { count: r.servings }) }}</template><template v-if="r.cookingTimeMinutes"> · {{ t('recipes.cookingTime', { count: r.cookingTimeMinutes }) }}</template>
          </span>
          <div class="flex gap-2">
            <NuxtLink :to="`/recipes/${r.id}`" class="btn-secondary">{{ t('common.open') }}</NuxtLink>
            <button v-if="canEdit" class="btn-danger" @click="remove(r.id)">{{ t('common.delete') }}</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
