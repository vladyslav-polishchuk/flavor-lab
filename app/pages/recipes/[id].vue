<script setup lang="ts">
import type { InternalApi } from 'nitropack/types'
import { youtubeVideoId } from '#shared/utils/video'

const { t } = useI18n()
const { ingredientName } = useIngredientName()
const { canEdit } = useHouse()
const { formatAmount } = useCurrency()
const { unitLabel } = useUnits()
const route = useRoute()
const id = route.params.id as string

// `/api/recipes/${id}` also matches `/api/recipes/:id/cook` and
// `/api/recipes/images`, so the response type has to be named.
const {
  data: recipe,
  pending,
  error,
  refresh,
} = await useFetch<InternalApi['/api/recipes/:id']['get']>(`/api/recipes/${id}`)

// YouTube links play right on the page; any other video link is a plain link.
const youtubeId = computed(() => youtubeVideoId(recipe.value?.videoUrl))

const editing = ref(false)
const saving = ref(false)
const errorMsg = ref('')

const cooking = ref(false)
const cookMsg = ref('')

async function markCooked() {
  if (!confirm(t('recipeDetail.confirmCooked'))) return
  errorMsg.value = ''
  cookMsg.value = ''
  cooking.value = true
  try {
    await $fetch(`/api/recipes/${id}/cook`, { method: 'POST' })
    await refresh()
    cookMsg.value = t('recipeDetail.cookedDone')
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('recipeDetail.couldNotCook')
  } finally {
    cooking.value = false
  }
}

const initial = computed(() => ({
  title: recipe.value?.title ?? '',
  description: recipe.value?.description ?? '',
  instructions: recipe.value?.instructions ?? '',
  servings: recipe.value?.servings ?? null,
  cookingTimeMinutes: recipe.value?.cookingTimeMinutes ?? null,
  reheatTimeMinutes: recipe.value?.reheatTimeMinutes ?? null,
  videoUrl: recipe.value?.videoUrl ?? '',
  ingredients: (recipe.value?.ingredients ?? []).map((i: any) => ({
    ingredientId: i.ingredientId,
    name: ingredientName(i),
    quantity: i.quantity,
    unit: i.unit,
    price: i.priceValue ?? null,
    priceQuantity: i.priceQuantity ?? 1,
    priceUnit: i.priceUnit ?? null,
  })),
  images: (recipe.value?.imageUrls ?? []).map((url: string, idx: number) => ({
    path: recipe.value?.imagePaths?.[idx] ?? '',
    url,
  })),
}))

const deleting = ref(false)

async function remove() {
  if (!confirm(t('recipes.confirmDelete'))) return
  errorMsg.value = ''
  deleting.value = true
  try {
    await $fetch(`/api/recipes/${id}`, { method: 'DELETE' })
    await navigateTo('/recipes')
  } catch (err) {
    const { statusMessage, message } = err as { statusMessage?: string; message?: string }
    errorMsg.value = statusMessage || message || t('common.somethingWrong')
    deleting.value = false
  }
}

async function save(payload: any) {
  errorMsg.value = ''
  saving.value = true
  try {
    await $fetch(`/api/recipes/${id}`, { method: 'PUT', body: payload })
    editing.value = false
    await refresh()
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('recipeDetail.couldNotSave')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center gap-3">
      <NuxtLink to="/recipes" class="btn-secondary">← {{ t('common.back') }}</NuxtLink>
      <h1 class="text-2xl font-bold text-slate-900">
        {{ editing ? t('recipeDetail.editRecipe') : recipe?.title }}
      </h1>
    </div>

    <p v-if="pending" class="flex items-center gap-2 text-slate-500">
      <span class="spinner" aria-hidden="true" />{{ t('common.loading') }}
    </p>
    <p v-else-if="error" class="text-red-600">{{ t('recipeDetail.notFound') }}</p>

    <template v-else-if="recipe">
      <div v-if="!editing" class="space-y-6">
        <div v-if="recipe.imageUrls?.length" class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <img
            v-for="(url, index) in recipe.imageUrls"
            :key="index"
            :src="url"
            alt="Recipe image"
            class="aspect-square w-full rounded-xl object-cover"
          />
        </div>

        <div class="card space-y-3">
          <div class="flex flex-wrap gap-2">
            <span
              v-if="recipe.servings"
              class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700"
            >
              🍽 {{ t('recipeDetail.serves', { count: recipe.servings }) }}
            </span>
            <span
              v-if="recipe.cookingTimeMinutes"
              class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700"
            >
              ⏱ {{ t('recipeDetail.cookingTime', { count: recipe.cookingTimeMinutes }) }}
            </span>
            <span
              v-if="recipe.reheatTimeMinutes"
              class="inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-sm font-medium text-orange-700"
            >
              ♨️ {{ t('recipeDetail.warmUpTime', { count: recipe.reheatTimeMinutes }) }}
            </span>
            <span
              v-if="recipe.canCookNow"
              class="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-sm font-medium text-emerald-800"
            >
              ✅ {{ t('recipes.cookNow') }}
            </span>
            <span
              class="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700"
            >
              👨‍🍳 {{ t('recipes.cookedThisMonth', { count: recipe.cookedThisMonth }) }} ·
              {{ t('recipes.cookedTotal', { count: recipe.cookedTotal }) }}
            </span>
          </div>
          <p v-if="recipe.description" class="text-slate-600">{{ recipe.description }}</p>
          <p v-else class="italic text-slate-400">{{ t('recipeDetail.noDescription') }}</p>
          <div v-if="recipe.instructions">
            <h2 class="mb-1 font-semibold text-slate-900">{{ t('recipeDetail.instructions') }}</h2>
            <p class="whitespace-pre-line text-slate-600">{{ recipe.instructions }}</p>
          </div>
        </div>

        <div v-if="recipe.videoUrl" class="card space-y-3">
          <div class="flex items-center justify-between gap-3">
            <h2 class="font-semibold text-slate-900">{{ t('recipeDetail.video') }}</h2>
            <a
              :href="recipe.videoUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-sm font-medium text-emerald-700 hover:underline"
            >
              {{ t('recipeDetail.openVideo') }} ↗
            </a>
          </div>
          <iframe
            v-if="youtubeId"
            :src="`https://www.youtube-nocookie.com/embed/${youtubeId}`"
            :title="t('recipeDetail.video')"
            class="aspect-video w-full rounded-xl"
            allow="
              accelerometer;
              clipboard-write;
              encrypted-media;
              gyroscope;
              picture-in-picture;
              web-share;
            "
            referrerpolicy="strict-origin-when-cross-origin"
            allowfullscreen
          />
        </div>

        <div class="card">
          <h2 class="mb-3 font-semibold text-slate-900">{{ t('recipeDetail.ingredients') }}</h2>
          <ul class="divide-y divide-slate-100">
            <li
              v-for="ing in recipe.ingredients"
              :key="ing.id"
              class="flex items-center justify-between gap-3 py-2"
            >
              <span class="flex items-center gap-2 text-slate-700">
                {{ ingredientName(ing) }}
                <span
                  v-if="!ing.inStock"
                  class="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600"
                >
                  {{ t('recipeDetail.outOfStock') }}
                </span>
              </span>
              <span class="flex items-center gap-2 text-sm">
                <!-- Full calculation: recipe amount x (price / reference amount)
                     = line total, with the currency shown to the left. -->
                <template v-if="ing.cost !== null && ing.cost !== undefined">
                  <span class="text-slate-400">
                    {{ ing.quantity ?? '' }} {{ unitLabel(ing.unit) }} ×
                    {{ formatAmount(ing.priceValue)
                    }}<template v-if="ing.priceUnit || (ing.priceQuantity ?? 1) > 1"
                      >/{{ ing.priceQuantity }} {{ unitLabel(ing.priceUnit) }}</template
                    >
                    =
                  </span>
                  <span class="font-medium text-emerald-700">{{ formatAmount(ing.cost) }}</span>
                </template>
                <span v-else class="text-slate-500">
                  {{ ing.quantity ?? '' }} {{ unitLabel(ing.unit) }}
                </span>
              </span>
            </li>
            <li v-if="!recipe.ingredients?.length" class="py-2 text-slate-400">
              {{ t('recipeDetail.noIngredients') }}
            </li>
          </ul>
          <div
            v-if="recipe.estimatedCost !== null && recipe.estimatedCost !== undefined"
            class="mt-3 flex items-center justify-between border-t border-slate-100 pt-3"
          >
            <span class="font-semibold text-slate-900">
              {{
                recipe.costIsPartial
                  ? t('recipeDetail.estimatedTotalApprox')
                  : t('recipeDetail.estimatedTotal')
              }}
            </span>
            <span class="font-semibold text-emerald-700">{{
              formatAmount(recipe.estimatedCost)
            }}</span>
          </div>
        </div>

        <p v-if="cookMsg" class="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {{ cookMsg }}
        </p>
        <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

        <div v-if="canEdit" class="flex flex-wrap justify-end gap-2">
          <button class="btn-danger" :disabled="deleting" :aria-busy="deleting" @click="remove">
            {{ t('common.delete') }}
          </button>
          <button class="btn-secondary" @click="editing = true">{{ t('common.edit') }}</button>
          <button class="btn-primary" :disabled="cooking" :aria-busy="cooking" @click="markCooked">
            {{ t('recipeDetail.markCooked') }}
          </button>
        </div>
      </div>

      <div v-else class="space-y-4">
        <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>
        <RecipeForm
          :initial="initial"
          :saving="saving"
          :submit-label="t('recipeDetail.saveChanges')"
          @submit="save"
        >
          <template #actions>
            <button type="button" class="btn-secondary" @click="editing = false">
              {{ t('common.cancel') }}
            </button>
          </template>
        </RecipeForm>
      </div>
    </template>
  </div>
</template>
