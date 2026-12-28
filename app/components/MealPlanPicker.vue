<script setup lang="ts">
// Modal for filling one meal slot: pick a saved recipe (searchable) to cook
// it here. Dishes cooked shortly before the slot are offered first ("In the
// fridge"): picking one plans warmed-up leftovers instead. Optional product
// groups (the Snack & Treat slot's snacks and treats, from pantry
// ingredients) add one serving of a product in one click.

interface PickerProduct {
  id: string
  name: string
  icon: string
  /** e.g. "30 g · ≈ zł2.10" */
  hint?: string
  inStock?: boolean
  tone?: 'snack' | 'treat'
}

interface FridgeDish {
  /** The entry where the dish is cooked. */
  id: string
  title: string
  imageUrl: string | null
  /** When it is cooked, e.g. "Sun · Dinner". */
  label: string
  /** Portions nobody is planned to eat yet; null when unknown. */
  left: number | null
  /** How long it takes to warm up; null when not set. */
  reheatTimeMinutes: number | null
}

interface PickerRecipe {
  id: string
  title: string
  imageUrls?: string[]
  cookingTimeMinutes?: number | null
  estimatedCost?: number | null
  costIsPartial?: boolean
  canCookNow?: boolean
}

const props = defineProps<{
  open: boolean
  heading: string
  subheading?: string
  recipes: PickerRecipe[]
  /** How many times each recipe (by id) is already in the visible period. */
  plannedCounts?: Record<string, number>
  /** Quick-pick product groups shown above the recipes; clicking one adds it. */
  products?: Array<{ title: string; items: PickerProduct[] }>
  /** Shown instead of the product groups when they are all empty. */
  productsEmptyHint?: string
  /** Dishes cooked shortly before this slot, offered as leftovers. */
  fridge?: FridgeDish[]
  /** A pick is being saved: choices are locked until it is done. */
  busy?: boolean
}>()

const emit = defineEmits<{
  pick: [recipeId: string]
  product: [ingredientId: string]
  leftover: [cookEntryId: string]
  close: []
}>()

const { t } = useI18n()
const { formatAmountCeil } = useCurrency()

const search = ref('')
const searchInput = ref<HTMLInputElement | null>(null)

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  const list = q ? props.recipes.filter((r) => r.title.toLowerCase().includes(q)) : props.recipes
  return [...list].sort((a, b) => a.title.localeCompare(b.title))
})

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    search.value = ''
    await nextTick()
    searchInput.value?.focus()
  },
)

// Enter in the search box picks the only (or first) match.
function pickFirst() {
  const first = filtered.value[0]
  if (first) emit('pick', first.id)
}

function onKeydown(event: KeyboardEvent) {
  if (props.open && event.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      @click.self="emit('close')"
    >
      <div
        role="dialog"
        aria-modal="true"
        :aria-label="heading"
        class="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div class="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 class="font-semibold text-slate-900">{{ heading }}</h2>
            <p v-if="subheading" class="text-sm text-slate-500">{{ subheading }}</p>
          </div>
          <span v-if="busy" class="spinner ml-auto mt-1 text-emerald-600" role="status">
            <span class="sr-only">{{ t('common.saving') }}</span>
          </span>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            :aria-label="t('common.cancel')"
            @click="emit('close')"
          >
            ✕
          </button>
        </div>

        <div
          v-if="products"
          class="max-h-[40vh] space-y-3 overflow-y-auto border-b border-slate-100 px-5 py-4 transition-opacity"
          :class="{ 'pointer-events-none opacity-60': busy }"
        >
          <template v-for="group in products" :key="group.title">
            <div v-if="group.items.length">
              <p class="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                {{ group.title }}
              </p>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="item in group.items"
                  :key="item.id"
                  type="button"
                  class="flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ring-1 ring-inset transition"
                  :class="
                    item.tone === 'treat'
                      ? 'bg-rose-50 text-rose-900 ring-rose-200 hover:bg-rose-100'
                      : 'bg-lime-50 text-lime-900 ring-lime-200 hover:bg-lime-100'
                  "
                  :title="item.inStock ? t('mealPlan.productInStock') : undefined"
                  @click="emit('product', item.id)"
                >
                  <span aria-hidden="true">{{ item.icon }}</span>
                  <span>{{ item.name }}</span>
                  <span v-if="item.hint" class="text-xs opacity-60">{{ item.hint }}</span>
                  <span v-if="item.inStock" class="text-xs text-emerald-600" aria-hidden="true"
                    >✓</span
                  >
                </button>
              </div>
            </div>
          </template>
          <p v-if="products.every((g) => g.items.length === 0)" class="text-sm text-slate-500">
            {{ productsEmptyHint }}
            <NuxtLink
              to="/pantry"
              class="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
            >
              {{ t('mealPlan.openPantry') }}
            </NuxtLink>
          </p>
        </div>

        <div
          v-if="fridge?.length"
          class="space-y-1.5 border-b border-slate-100 px-5 py-3 transition-opacity"
          :class="{ 'pointer-events-none opacity-60': busy }"
        >
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-400">
            ♨️ {{ t('mealPlan.inTheFridge') }}
          </p>
          <button
            v-for="f in fridge"
            :key="f.id"
            type="button"
            class="flex w-full items-center gap-3 rounded-xl border border-dashed border-orange-200 bg-orange-50/60 px-2 py-1.5 text-left transition hover:bg-orange-100/70 focus:bg-orange-100/70 focus:outline-none"
            @click="emit('leftover', f.id)"
          >
            <img
              v-if="f.imageUrl"
              :src="f.imageUrl"
              alt=""
              class="h-9 w-9 shrink-0 rounded-lg object-cover"
            />
            <span
              v-else
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white"
              >🍽</span
            >
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium text-slate-900">{{ f.title }}</span>
              <span class="block text-xs text-slate-500">
                {{ t('mealPlan.cookedOn', { when: f.label }) }}
                <span v-if="f.reheatTimeMinutes" :title="t('mealPlan.warmUpTime')">
                  · ♨️ {{ t('recipes.cookingTime', { count: f.reheatTimeMinutes }) }}
                </span>
              </span>
            </span>
            <span
              v-if="f.left !== null"
              class="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-orange-700 ring-1 ring-inset ring-orange-200"
            >
              {{ t('mealPlan.leftShort', { count: f.left }) }}
            </span>
          </button>
        </div>

        <div class="px-5 pt-4">
          <input
            ref="searchInput"
            v-model="search"
            type="search"
            class="input"
            :placeholder="t('mealPlan.searchRecipes')"
            :disabled="busy"
            @keydown.enter.prevent="pickFirst"
          />
        </div>

        <ul
          class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3 transition-opacity"
          :class="{ 'pointer-events-none opacity-60': busy }"
        >
          <li v-for="r in filtered" :key="r.id">
            <button
              type="button"
              class="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-emerald-50 focus:bg-emerald-50 focus:outline-none"
              @click="emit('pick', r.id)"
            >
              <img
                v-if="r.imageUrls?.length"
                :src="r.imageUrls[0]"
                alt=""
                class="h-11 w-11 shrink-0 rounded-lg object-cover"
              />
              <span
                v-else
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xl"
                >🍽</span
              >
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium text-slate-900">{{ r.title }}</span>
                <span class="flex gap-2 text-xs text-slate-400">
                  <span v-if="r.cookingTimeMinutes"
                    >⏱ {{ t('recipes.cookingTime', { count: r.cookingTimeMinutes }) }}</span
                  >
                  <span
                    v-if="r.estimatedCost !== null && r.estimatedCost !== undefined"
                    :title="r.costIsPartial ? t('mealPlan.costPartialHint') : undefined"
                  >
                    💰 {{ formatAmountCeil(r.estimatedCost) }}{{ r.costIsPartial ? '+' : '' }}
                  </span>
                  <span v-if="r.canCookNow" class="text-emerald-600"
                    >✅ {{ t('mealPlan.inStock') }}</span
                  >
                </span>
              </span>
              <span
                v-if="plannedCounts?.[r.id]"
                class="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 ring-1 ring-inset ring-sky-200"
              >
                {{ t('mealPlan.timesPlanned', { count: plannedCounts[r.id] }) }}
              </span>
            </button>
          </li>
          <li v-if="recipes.length === 0" class="px-2 py-6 text-center text-sm text-slate-500">
            {{ t('mealPlan.noRecipes') }}
          </li>
          <li
            v-else-if="filtered.length === 0"
            class="px-2 py-6 text-center text-sm text-slate-500"
          >
            {{ t('mealPlan.noRecipeMatches') }}
          </li>
        </ul>
      </div>
    </div>
  </Teleport>
</template>
