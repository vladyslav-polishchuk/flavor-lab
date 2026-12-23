<script setup lang="ts">
// Modal for filling one meal slot: pick a saved recipe (searchable) or type a
// free-text note for dishes that aren't recipes ("Yogurt with berries").
// Optional preset groups (e.g. snack / treat kinds) add a note in one click.

interface PickerRecipe {
  id: string
  title: string
  imageUrls?: string[]
  cookingTimeMinutes?: number | null
  canCookNow?: boolean
}

const props = defineProps<{
  open: boolean
  heading: string
  subheading?: string
  recipes: PickerRecipe[]
  /** How many times each recipe (by id) is already in the visible period. */
  plannedCounts?: Record<string, number>
  /** Quick-pick groups shown above the recipes; clicking one adds it as a note. */
  presets?: Array<{ title: string; items: string[] }>
  notePlaceholder?: string
}>()

const emit = defineEmits<{
  pick: [recipeId: string]
  note: [text: string]
  close: []
}>()

const { t } = useI18n()

const search = ref('')
const note = ref('')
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
    note.value = ''
    await nextTick()
    searchInput.value?.focus()
  },
)

function submitNote() {
  const text = note.value.trim()
  if (text) emit('note', text)
}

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
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            :aria-label="t('common.cancel')"
            @click="emit('close')"
          >
            ✕
          </button>
        </div>

        <div v-if="presets?.length" class="space-y-3 border-b border-slate-100 px-5 py-4">
          <div v-for="group in presets" :key="group.title">
            <p class="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">{{ group.title }}</p>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="item in group.items"
                :key="item"
                type="button"
                class="rounded-full bg-amber-50 px-3 py-1 text-sm text-amber-900 ring-1 ring-inset ring-amber-200 transition hover:bg-amber-100"
                @click="emit('note', item)"
              >
                {{ item }}
              </button>
            </div>
          </div>
        </div>

        <div class="px-5 pt-4">
          <input
            ref="searchInput"
            v-model="search"
            type="search"
            class="input"
            :placeholder="t('mealPlan.searchRecipes')"
            @keydown.enter.prevent="pickFirst"
          />
        </div>

        <ul class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3">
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
              <span v-else class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xl">🍽</span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium text-slate-900">{{ r.title }}</span>
                <span class="flex gap-2 text-xs text-slate-400">
                  <span v-if="r.cookingTimeMinutes">⏱ {{ t('recipes.cookingTime', { count: r.cookingTimeMinutes }) }}</span>
                  <span v-if="r.canCookNow" class="text-emerald-600">✅ {{ t('mealPlan.inStock') }}</span>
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
          <li v-else-if="filtered.length === 0" class="px-2 py-6 text-center text-sm text-slate-500">
            {{ t('mealPlan.noRecipeMatches') }}
          </li>
        </ul>

        <form class="flex gap-2 border-t border-slate-100 px-5 py-4" @submit.prevent="submitNote">
          <input
            v-model="note"
            type="text"
            maxlength="200"
            class="input"
            :placeholder="notePlaceholder ?? t('mealPlan.notePlaceholder')"
            :aria-label="t('mealPlan.noteLabel')"
          />
          <button type="submit" class="btn-secondary shrink-0" :disabled="!note.trim()">
            📝 {{ t('mealPlan.addNote') }}
          </button>
        </form>
      </div>
    </div>
  </Teleport>
</template>
