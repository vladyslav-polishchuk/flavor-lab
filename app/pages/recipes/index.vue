<script setup lang="ts">
const { t } = useI18n()
const { canEdit } = useHouse()
const { formatAmountCeil } = useCurrency()
const { data: recipes, pending } = await useFetch('/api/recipes', { default: () => [] })
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold text-slate-900">{{ t('recipes.title') }}</h1>
      <NuxtLink v-if="canEdit" to="/recipes/new" class="btn-primary">{{
        t('recipes.newRecipe')
      }}</NuxtLink>
    </div>

    <p v-if="pending" class="flex items-center gap-2 text-slate-500">
      <span class="spinner" aria-hidden="true" />{{ t('common.loading') }}
    </p>

    <div v-else-if="recipes.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">📖</div>
      <p class="mt-2">{{ t('recipes.empty') }}</p>
    </div>

    <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div
        v-for="r in recipes"
        :key="r.id"
        class="card flex flex-col justify-between"
        :class="{ 'ring-2 ring-emerald-400': r.canCookNow }"
      >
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
          <div class="flex items-start justify-between gap-2">
            <NuxtLink
              :to="`/recipes/${r.id}`"
              class="text-lg font-semibold text-slate-900 hover:text-emerald-700"
            >
              {{ r.title }}
            </NuxtLink>
            <span
              class="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-medium"
              :class="
                r.canCookNow ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
              "
            >
              <template v-if="r.canCookNow">✅ {{ t('recipes.cookNow') }}</template>
              <template v-else>🛒 {{ t('recipes.notEnough') }}</template>
            </span>
          </div>
          <p v-if="r.description" class="mt-1 text-sm text-slate-500">{{ r.description }}</p>
          <p v-else class="mt-1 text-sm italic text-slate-300">{{ t('recipes.noDescription') }}</p>
        </div>
        <div class="mt-4 flex flex-wrap gap-2">
          <span
            v-if="r.estimatedCost !== null && r.estimatedCost !== undefined"
            class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700"
          >
            💰
            {{
              r.costIsPartial
                ? t('recipes.estimatedCostApprox', { amount: formatAmountCeil(r.estimatedCost) })
                : t('recipes.estimatedCost', { amount: formatAmountCeil(r.estimatedCost) })
            }}
          </span>
          <span
            v-if="r.cookingTimeMinutes"
            class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700"
          >
            ⏱ {{ t('recipes.cookingTime', { count: r.cookingTimeMinutes }) }}
          </span>
          <span
            v-if="r.reheatTimeMinutes"
            class="inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-sm font-medium text-orange-700"
          >
            ♨️ {{ t('recipes.warmUpTime', { count: r.reheatTimeMinutes }) }}
          </span>
          <span
            v-if="r.servings"
            class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700"
          >
            🍽 {{ t('recipes.serves', { count: r.servings }) }}
          </span>
          <span
            class="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600"
          >
            🥕 {{ t('recipes.ingredientsCount', { count: r.ingredientCount }) }}
          </span>
          <span
            class="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700"
          >
            👨‍🍳 {{ t('recipes.cookedThisMonth', { count: r.cookedThisMonth }) }} ·
            {{ t('recipes.cookedTotal', { count: r.cookedTotal }) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
