<script setup lang="ts">
// Pantry: one card per house ingredient carrying its stock, typical price and
// shelf life (the ingredients catalog is the single source of truth). Cards
// handle quick stock edits; the ingredient dialog creates new ingredients and
// edits price / shelf life. There is intentionally no delete button — rows
// persist with the house.
import {
  CATEGORY_ICONS,
  INGREDIENT_CATEGORIES,
  categoryRank,
  shelfLifeBucket,
  type PantryIngredient,
  type ShelfLifeBucket,
} from '~/utils/pantry'
import { LOCALE_CODES } from '#shared/utils/locales'

const { t } = useI18n()
const { nameIncludes, byIngredientName } = useIngredientName()
const { canEdit } = useHouse()
const { unitOptions } = useUnits()
// `deep: true` is required: cards edit stock in place and we intentionally
// avoid refresh() to keep input focus. Nuxt's default shallow data ref wouldn't
// react to those nested mutations.
const { data: items, pending } = await useFetch<PantryIngredient[]>('/api/ingredients', {
  default: () => [],
  deep: true,
})

const errorMsg = ref('')

// Ingredients are translated when created; names that missed it (made before
// translations existed, or while the AI was unavailable) are caught up when
// someone who can edit opens this page. New translations are merged in place,
// not refetched, so cards keep their focus; a failure just leaves the names
// as typed until the next visit.
onMounted(async () => {
  if (!canEdit.value) return
  if (!items.value.some((i) => LOCALE_CODES.some((code) => !i.translations?.[code]))) return
  try {
    const { translated } = await $fetch<{ translated: number }>('/api/ingredients/translate', { method: 'POST' })
    if (translated === 0) return
    const fresh = await $fetch<PantryIngredient[]>('/api/ingredients')
    const byId = new Map(fresh.map((i) => [i.id, i.translations]))
    for (const item of items.value) item.translations = byId.get(item.id) ?? item.translations
  } catch {
    // Retried on the next visit.
  }
})

// --- Stock edits from cards (debounced, saved silently) ---

// Send only the stock facets: price and shelf life are owned by the dialog, so
// a late debounced save can never overwrite what was just saved there.
async function saveStock(item: PantryIngredient) {
  try {
    await $fetch(`/api/ingredients/${item.id}`, {
      method: 'PATCH',
      body: {
        stockQuantity: Math.max(0, Number(item.stockQuantity) || 0),
        stockUnit: item.stockUnit || null,
      },
    })
  } catch (err: any) {
    errorMsg.value = err?.data?.statusMessage || err?.statusMessage || err?.message || t('common.somethingWrong')
  }
}

// Per-item debounce: rapid taps on +/- coalesce into a single request.
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>()

function scheduleSave(item: PantryIngredient) {
  errorMsg.value = ''
  const timer = saveTimers.get(item.id)
  if (timer) clearTimeout(timer)
  saveTimers.set(
    item.id,
    setTimeout(() => {
      saveTimers.delete(item.id)
      void saveStock(item)
    }, 500),
  )
}

/** Send a pending debounced save right away (if any). */
function flushSave(id: string) {
  const timer = saveTimers.get(id)
  if (!timer) return
  clearTimeout(timer)
  saveTimers.delete(id)
  const item = items.value.find((i) => i.id === id)
  if (item) void saveStock(item)
}

// Flush pending saves so nothing is lost on navigation/unmount.
onBeforeUnmount(() => {
  for (const id of [...saveTimers.keys()]) flushSave(id)
})

function adjust(item: PantryIngredient, delta: number) {
  // Round away float noise (0.1 + 0.2) from fractional stock.
  item.stockQuantity = Math.max(0, Math.round((Number(item.stockQuantity) + delta) * 1000) / 1000)
  scheduleSave(item)
}

function setQuantity(item: PantryIngredient, value: number) {
  item.stockQuantity = value
  scheduleSave(item)
}

function setUnit(item: PantryIngredient, unit: string | null) {
  item.stockUnit = unit
  scheduleSave(item)
}

// --- Create / edit dialog ---

const dialogOpen = ref(false)
const editingId = ref<string | null>(null)
const editing = computed(() => items.value.find((i) => i.id === editingId.value) ?? null)

function openCreate() {
  editingId.value = null
  dialogOpen.value = true
}

function openEdit(id: string) {
  // The dialog loads the item's current values; make sure a pending card edit
  // reaches the server first so the two can't race.
  flushSave(id)
  editingId.value = id
  dialogOpen.value = true
}

function closeDialog() {
  dialogOpen.value = false
}

// Briefly ring the card that was just added/edited so it's easy to spot.
const highlightId = ref<string | null>(null)
let highlightTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(highlightTimer))

async function onSaved(saved: PantryIngredient) {
  const existing = items.value.find((i) => i.id === saved.id)
  if (existing) Object.assign(existing, saved)
  else items.value.push(saved)
  dialogOpen.value = false

  highlightId.value = saved.id
  clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => (highlightId.value = null), 2000)
  await nextTick()
  document.getElementById(`pantry-${saved.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

// --- Filters & sorting ---

type StockFilter = 'all' | 'in' | 'out'
type PriceFilter = 'all' | 'priced' | 'unpriced'
type SortKey = 'name-asc' | 'name-desc' | 'category' | 'in-stock' | 'shelf-asc' | 'shelf-desc' | 'newest'

const search = ref('')
const stockFilter = ref<StockFilter>('all')
const shelfFilter = ref<'all' | ShelfLifeBucket>('all')
const priceFilter = ref<PriceFilter>('all')
// '' = all units, 'none' = items without a stock unit, otherwise a unit code.
const unitFilter = ref('')
// '' = all categories, 'none' = items without one, otherwise a category.
const categoryFilter = ref('')
const sortKey = ref<SortKey>('name-asc')
// The selects are collapsed behind a toggle on phones to keep the list in view.
const showFilters = ref(false)

const activeFilterCount = computed(
  () =>
    [
      categoryFilter.value !== '',
      shelfFilter.value !== 'all',
      priceFilter.value !== 'all',
      unitFilter.value !== '',
      sortKey.value !== 'name-asc',
    ].filter(Boolean).length,
)
const anyFilter = computed(
  () => search.value.trim() !== '' || stockFilter.value !== 'all' || activeFilterCount.value > 0,
)

function resetFilters() {
  search.value = ''
  stockFilter.value = 'all'
  shelfFilter.value = 'all'
  priceFilter.value = 'all'
  unitFilter.value = ''
  categoryFilter.value = ''
  sortKey.value = 'name-asc'
}

// Everything except the stock filter, so the stock chips can show live counts.
const baseFiltered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return items.value.filter((it) => {
    if (q && !nameIncludes(it, q)) return false
    if (categoryFilter.value === 'none' && it.category) return false
    if (categoryFilter.value && categoryFilter.value !== 'none' && it.category !== categoryFilter.value) return false
    if (shelfFilter.value !== 'all' && shelfLifeBucket(it.shelfLifeDays) !== shelfFilter.value) return false
    if (priceFilter.value === 'priced' && it.price === null) return false
    if (priceFilter.value === 'unpriced' && it.price !== null) return false
    if (unitFilter.value === 'none' && it.stockUnit) return false
    if (unitFilter.value && unitFilter.value !== 'none' && it.stockUnit !== unitFilter.value) return false
    return true
  })
})

const stockCounts = computed(() => {
  const inStock = baseFiltered.value.filter((i) => i.stockQuantity > 0).length
  return { all: baseFiltered.value.length, in: inStock, out: baseFiltered.value.length - inStock }
})

const stockTabs = computed(() => [
  { value: 'all' as const, label: t('pantry.stockAll'), count: stockCounts.value.all },
  { value: 'in' as const, label: t('pantry.stockIn'), count: stockCounts.value.in },
  { value: 'out' as const, label: t('pantry.stockOut'), count: stockCounts.value.out },
])

const visibleItems = computed(() => {
  const list = baseFiltered.value.filter((it) =>
    stockFilter.value === 'in' ? it.stockQuantity > 0 : stockFilter.value === 'out' ? it.stockQuantity <= 0 : true,
  )
  const byName = byIngredientName
  // Items without a shelf life always go last, whichever direction.
  const byShelf = (a: PantryIngredient, b: PantryIngredient, dir: 1 | -1) => {
    if (a.shelfLifeDays === null || b.shelfLifeDays === null) {
      return a.shelfLifeDays === b.shelfLifeDays ? byName(a, b) : a.shelfLifeDays === null ? 1 : -1
    }
    return (a.shelfLifeDays - b.shelfLifeDays) * dir || byName(a, b)
  }

  const sorters: Record<SortKey, (a: PantryIngredient, b: PantryIngredient) => number> = {
    'name-asc': byName,
    'name-desc': (a, b) => byName(b, a),
    // Shopping-list order: by store section, uncategorized last.
    category: (a, b) => categoryRank(a.category) - categoryRank(b.category) || byName(a, b),
    'in-stock': (a, b) => Number(b.stockQuantity > 0) - Number(a.stockQuantity > 0) || byName(a, b),
    'shelf-asc': (a, b) => byShelf(a, b, 1),
    'shelf-desc': (a, b) => byShelf(a, b, -1),
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt) || byName(a, b),
  }
  return [...list].sort(sorters[sortKey.value])
})

const sortOptions = computed(() => [
  { value: 'name-asc', label: t('pantry.sortNameAsc') },
  { value: 'name-desc', label: t('pantry.sortNameDesc') },
  { value: 'category', label: t('pantry.sortCategory') },
  { value: 'in-stock', label: t('pantry.sortInStock') },
  { value: 'shelf-asc', label: t('pantry.sortShelfAsc') },
  { value: 'shelf-desc', label: t('pantry.sortShelfDesc') },
  { value: 'newest', label: t('pantry.sortNewest') },
])

const shelfOptions = computed(() => [
  { value: 'all', label: t('pantry.shelfAny') },
  { value: 'short', label: t('pantry.shelfShort') },
  { value: 'medium', label: t('pantry.shelfMedium') },
  { value: 'long', label: t('pantry.shelfLong') },
  { value: 'unset', label: t('pantry.shelfUnset') },
])

const categoryOptions = computed(() => [
  { value: '', label: t('pantry.categoryAny') },
  ...INGREDIENT_CATEGORIES.map((c) => ({ value: c, label: `${CATEGORY_ICONS[c]} ${t(`categories.${c}`)}` })),
  { value: 'none', label: t('pantry.categoryUnset') },
])

const priceOptions = computed(() => [
  { value: 'all', label: t('pantry.priceAny') },
  { value: 'priced', label: t('pantry.priced') },
  { value: 'unpriced', label: t('pantry.unpriced') },
])
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">{{ t('pantry.title') }}</h1>
        <p class="mt-1 text-slate-500">{{ t('pantry.subtitle') }}</p>
      </div>
      <button v-if="canEdit" type="button" class="btn-primary" @click="openCreate">
        + {{ t('pantry.newIngredient') }}
      </button>
    </div>

    <p v-if="!canEdit" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
      {{ t('house.viewerReadonly') }}
    </p>

    <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

    <p v-if="pending" class="text-slate-500">{{ t('common.loading') }}</p>

    <div v-else-if="items.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">🥫</div>
      <p class="mt-2">{{ t('pantry.empty') }}</p>
      <button v-if="canEdit" type="button" class="btn-primary mt-4" @click="openCreate">
        + {{ t('pantry.newIngredient') }}
      </button>
    </div>

    <template v-else>
      <!-- Filter & sort panel -->
      <section class="card space-y-3 p-4" :aria-label="t('pantry.filtersToggle')">
        <div class="flex gap-2">
          <input
            v-model="search"
            type="search"
            class="input"
            :placeholder="t('pantry.searchPlaceholder')"
            :aria-label="t('pantry.searchLabel')"
          />
          <button
            type="button"
            class="btn-secondary shrink-0 px-3 sm:hidden"
            :aria-expanded="showFilters"
            aria-controls="pantry-filters"
            @click="showFilters = !showFilters"
          >
            ⚙️
            <span v-if="activeFilterCount" class="rounded-full bg-emerald-600 px-1.5 text-xs text-white">
              {{ activeFilterCount }}
            </span>
            <span class="sr-only">{{ t('pantry.filtersToggle') }}</span>
          </button>
        </div>

        <div class="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="radiogroup" :aria-label="t('pantry.stockLabel')">
          <button
            v-for="tab in stockTabs"
            :key="tab.value"
            type="button"
            role="radio"
            :aria-checked="stockFilter === tab.value"
            class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition"
            :class="
              stockFilter === tab.value
                ? 'bg-emerald-600 text-white ring-emerald-600'
                : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-100'
            "
            @click="stockFilter = tab.value"
          >
            {{ tab.label }}
            <span class="tabular-nums" :class="stockFilter === tab.value ? 'text-emerald-100' : 'text-slate-400'">
              {{ tab.count }}
            </span>
          </button>
        </div>

        <div
          id="pantry-filters"
          class="grid-cols-2 gap-2 sm:grid sm:grid-cols-5"
          :class="showFilters ? 'grid' : 'hidden'"
        >
          <div>
            <label class="label text-xs" for="pantry-sort">{{ t('pantry.sortLabel') }}</label>
            <select id="pantry-sort" v-model="sortKey" class="input">
              <option v-for="o in sortOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
          </div>
          <div>
            <label class="label text-xs" for="pantry-category">{{ t('pantry.filterCategory') }}</label>
            <select id="pantry-category" v-model="categoryFilter" class="input">
              <option v-for="o in categoryOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
          </div>
          <div>
            <label class="label text-xs" for="pantry-shelf">{{ t('pantry.filterShelf') }}</label>
            <select id="pantry-shelf" v-model="shelfFilter" class="input">
              <option v-for="o in shelfOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
          </div>
          <div>
            <label class="label text-xs" for="pantry-price">{{ t('pantry.filterPrice') }}</label>
            <select id="pantry-price" v-model="priceFilter" class="input">
              <option v-for="o in priceOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
          </div>
          <div>
            <label class="label text-xs" for="pantry-unit">{{ t('pantry.filterUnit') }}</label>
            <select id="pantry-unit" v-model="unitFilter" class="input">
              <option value="">{{ t('pantry.allUnits') }}</option>
              <option value="none">{{ t('pantry.noUnit') }}</option>
              <option v-for="u in unitOptions" :key="u.code" :value="u.code">{{ u.label }}</option>
            </select>
          </div>
        </div>

        <div class="flex items-center justify-between text-sm text-slate-500">
          <span>{{ t('pantry.showing', { shown: visibleItems.length, total: items.length }) }}</span>
          <button
            v-if="anyFilter"
            type="button"
            class="font-medium text-emerald-700 hover:text-emerald-800"
            @click="resetFilters"
          >
            {{ t('pantry.resetFilters') }}
          </button>
        </div>
      </section>

      <div v-if="visibleItems.length === 0" class="card text-center text-slate-500">
        {{ t('pantry.noMatches') }}
      </div>

      <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <PantryCard
          v-for="item in visibleItems"
          :id="`pantry-${item.id}`"
          :key="item.id"
          :item="item"
          :can-edit="canEdit"
          :highlighted="highlightId === item.id"
          @adjust="adjust(item, $event)"
          @set-quantity="setQuantity(item, $event)"
          @set-unit="setUnit(item, $event)"
          @edit="openEdit(item.id)"
        />
      </div>
    </template>

    <IngredientDialog
      v-if="canEdit"
      :open="dialogOpen"
      :ingredient="editing"
      :existing="items"
      @close="closeDialog"
      @saved="onSaved"
      @edit-existing="openEdit"
    />
  </div>
</template>
