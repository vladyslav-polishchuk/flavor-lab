<script setup lang="ts">
import { CATEGORY_ICONS, categoryRank } from '~/utils/pantry'

const { t, locale } = useI18n()
const { ingredientName, findByName, byIngredientName } = useIngredientName()
const { canEdit } = useHouse()
const { unitLabel } = useUnits()
const { formatAmount } = useCurrency()
const { data: recipes } = await useFetch('/api/recipes', { default: () => [] })
// Existing house ingredients power the manual-add autocomplete; a name that
// matches one (in any language) adds that ingredient, while free text creates
// a new one.
const { data: ingredients, refresh: refreshIngredients } = await useFetch('/api/ingredients', {
  default: () => [],
})
// `deep: true` so inline quantity edits on a row stay reactive without a full
// refresh (which would drop input focus / reorder the list).
const {
  data: list,
  pending,
  refresh,
} = await useFetch('/api/shopping-list', {
  default: () => [],
  deep: true,
})

const ingredientNames = computed(() => [
  ...new Set(
    [...(ingredients.value as any[])].sort(byIngredientName).map(ingredientName).filter(Boolean),
  ),
])

// Expected price of an item: its quantity at the ingredient's catalog price.
// Computed here (not on the server) so it follows inline quantity edits.
function itemCost(item: any): number | null {
  if (typeof item.quantity !== 'number' || Number.isNaN(item.quantity)) return null
  if (typeof item.unitPrice !== 'number') return null
  return item.quantity * item.unitPrice
}

// Expected spend for the whole list and for what's still unchecked, plus how
// many items couldn't be priced (no price, no quantity or unit mismatch).
const costSummary = computed(() => {
  let total = 0
  let remaining = 0
  let unpriced = 0
  for (const item of list.value as any[]) {
    // Already at home: nothing to pay for unless moved to the items to buy.
    if (item.covered) continue
    const cost = itemCost(item)
    if (cost === null) {
      unpriced += 1
      continue
    }
    total += cost
    if (!item.checked) remaining += cost
  }
  const hasChecked = (list.value as any[]).some((i) => i.checked)
  return { total, remaining, unpriced, hasChecked }
})

// What's still to buy stays on top; bought items drop into a collapsible
// "in the cart" section so the list shrinks as you shop. Items the pantry
// already covers sit below, apart: "running low" ones (enough for the
// recipes, little left after) stand out with a one-tap "+1 pack", the rest
// are greyed out at the bottom. Neither counts towards progress or the total.
//
// Every section is in shop order: by store category (things that sit together
// in the shop are listed together; uncategorized last), then alphabetically.
const shopOrder = computed(() => {
  return [...list.value].sort(
    (a, b) => categoryRank(a.category) - categoryRank(b.category) || byIngredientName(a, b),
  )
})
const toBuy = computed(() => shopOrder.value.filter((i) => !i.checked && !i.covered))
const inCart = computed(() => shopOrder.value.filter((i) => i.checked))
const runningLow = computed(() => shopOrder.value.filter((i) => i.covered && i.runningLow))
const atHome = computed(() => shopOrder.value.filter((i) => i.covered && !i.runningLow))

// What's to buy, split into category groups with a heading each. Headings are
// left out while nothing on the list has a category (a lone "Other").
const toBuyGroups = computed(() => {
  const groups: Array<{ key: string; items: typeof toBuy.value }> = []
  for (const item of toBuy.value) {
    const key = item.category ?? 'other'
    if (groups.at(-1)?.key !== key) groups.push({ key, items: [] })
    groups.at(-1)!.items.push(item)
  }
  return groups
})
const showCategoryHeadings = computed(() => toBuyGroups.value.some((g) => g.key !== 'other'))
const showCart = ref(false)
const showAtHome = ref(true)
const shoppable = computed(() => toBuy.value.length + inCart.value.length)
const progress = computed(() =>
  shoppable.value === 0 ? 0 : Math.round((inCart.value.length / shoppable.value) * 100),
)

type Amount = { quantity: number | null; unit: string | null }

// A quantity without float noise, in the page's locale ("0.5", "1,25").
function qty(n: number): string {
  return n.toLocaleString(locale.value, { maximumFractionDigits: 3 })
}

function amountText(a: Amount | null | undefined): string {
  if (!a || typeof a.quantity !== 'number') return ''
  return `${qty(a.quantity)} ${unitLabel(a.unit)}`.trim()
}

// How many packs an item's amount is, when it's a whole number of them and
// worth saying ("2 × 500 ml"); null for loose products, single-piece packs
// and amounts edited off the pack grid.
function packCount(item: any): number | null {
  const p = item.pack as Amount | null
  if (
    !p ||
    typeof p.quantity !== 'number' ||
    typeof item.quantity !== 'number' ||
    item.unit !== p.unit
  )
    return null
  if (p.unit === 'pieces' && p.quantity === 1) return null
  const n = item.quantity / p.quantity
  return Math.round(n) >= 1 && Math.abs(n - Math.round(n)) < 1e-6 ? Math.round(n) : null
}

// What to buy: "1 × 500 ml", else the plain amount.
function buyText(item: any): string {
  const n = packCount(item)
  return n !== null ? `${n} × ${amountText(item.pack)}` : amountText(item)
}

// "need 15 ml · have 40 ml": what the recipes use and what's at home, when
// that explains the amount (a need equal to what's bought goes unsaid).
function needLine(item: any): string {
  const parts: string[] = []
  const need = amountText(item.need)
  if (need && (item.covered || need !== amountText(item)))
    parts.push(t('shoppingList.need', { amount: need }))
  if (item.have && (item.covered || item.need))
    parts.push(t('shoppingList.have', { amount: amountText(item.have) }))
  return parts.join(' · ')
}

// The buy button of an item the pantry covers: one pack, else "Buy anyway".
function coveredBuyLabel(item: any): string {
  return item.pack ? `＋ ${amountText(item.pack)}` : t('shoppingList.buyAnyway')
}

// Step a pack-sized amount by whole packs (never below one: ✕ removes).
function stepPacks(item: any, delta: 1 | -1) {
  const n = packCount(item)
  if (n === null || n + delta < 1) return
  item.quantity = Math.round((n + delta) * item.pack.quantity * 1000) / 1000
  void updateQuantity(item)
}

// The planning card fills the list from saved recipes or from the snacks &
// treats planned in the meal plan for a week.
const planSource = ref<'recipes' | 'snacks'>('recipes')

// "22 – 28 Dec" for the meal-plan weeks (their Mondays) an item buys snacks for.
const weekFmt = computed(
  () => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short' }),
)
function snackWeeksText(item: any): string {
  return ((item.snackWeeks ?? []) as string[])
    .map((monday) =>
      weekFmt.value.formatRange(parseIsoDate(monday)!, parseIsoDate(addDaysIso(monday, 6))!),
    )
    .join(', ')
}

const selected = ref<string[]>([])
const generating = ref(false)
// Generating either adds to the current list or replaces its recipe items.
// Adding is the default since it never throws anything away.
const mode = ref<'append' | 'replace'>('append')
// Manual items survive both modes, so the choice only matters (and is only
// shown) once the list has recipe-generated items.
const hasRecipeItems = computed(() => (list.value as any[]).some((i) => i.source === 'recipe'))
// Replacing also drops snacks added from the meal plan (they're generated
// items too), so the hint says so when there are any.
const hasSnackItems = computed(() => (list.value as any[]).some((i) => i.snackWeeks?.length))
// Recipes whose ingredients are still on the list (unchecked), flagged on the
// picker so adding the same recipe twice is a conscious choice.
const recipesOnList = computed(
  () =>
    new Set(
      (list.value as any[])
        .filter((i) => !i.checked)
        .flatMap((i) => (i.recipes ?? []).map((r: any) => r.id)),
    ),
)
const errorMsg = ref('')

const newItem = reactive({ name: '', quantity: null as number | null, unit: '' })
const adding = ref(false)

function toggleSelect(id: string) {
  const i = selected.value.indexOf(id)
  if (i === -1) selected.value.push(id)
  else selected.value.splice(i, 1)
}

async function addItem() {
  if (!newItem.name.trim()) return
  errorMsg.value = ''
  adding.value = true
  try {
    await $fetch('/api/shopping-list', {
      method: 'POST',
      body: {
        ingredientId: findByName(ingredients.value as any[], newItem.name)?.id ?? null,
        name: newItem.name.trim(),
        quantity:
          typeof newItem.quantity === 'number' && !Number.isNaN(newItem.quantity)
            ? newItem.quantity
            : null,
        unit: newItem.unit.trim() || null,
      },
    })
    newItem.name = ''
    newItem.quantity = null
    newItem.unit = ''
    // Refresh both the list and the ingredient catalog so a newly created
    // ingredient shows up in the autocomplete.
    await Promise.all([refresh(), refreshIngredients()])
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('shoppingList.couldNotAdd')
  } finally {
    adding.value = false
  }
}

// Persist an inline quantity edit. The quantity is what gets added to stock
// when the item is checked, so editing it before checking covers the
// "needed 1, bought a 10-pack" case.
async function updateQuantity(item: any) {
  const qty =
    typeof item.quantity === 'number' && !Number.isNaN(item.quantity)
      ? Math.max(0, item.quantity)
      : null
  item.quantity = qty
  try {
    await $fetch(`/api/shopping-list/${item.id}`, {
      method: 'PATCH',
      body: { quantity: qty },
    })
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('common.somethingWrong')
  }
}

async function generate() {
  if (selected.value.length === 0) return
  errorMsg.value = ''
  generating.value = true
  try {
    await $fetch('/api/shopping-list/generate', {
      method: 'POST',
      body: { recipeIds: selected.value, mode: hasRecipeItems.value ? mode.value : 'append' },
    })
    selected.value = []
    await refresh()
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('shoppingList.couldNotGenerate')
  } finally {
    generating.value = false
  }
}

// Items whose check toggle is still in flight, so a double tap can't send a
// second, conflicting request (the server adjusts pantry stock on each one).
const toggling = ref(new Set<string>())

// Optimistic: flip the item locally so the tap feels instant on a shaky
// in-store connection, then persist; revert if the request fails. No refresh
// needed — the to-buy / in-cart sections are computed from local state.
async function toggleChecked(item: any) {
  if (!canEdit.value || toggling.value.has(item.id)) return
  errorMsg.value = ''
  const next = !item.checked
  item.checked = next
  toggling.value.add(item.id)
  try {
    await $fetch(`/api/shopping-list/${item.id}`, {
      method: 'PATCH',
      body: { checked: next },
    })
  } catch (err: any) {
    item.checked = !next
    errorMsg.value = err?.statusMessage || err?.message || t('common.somethingWrong')
  } finally {
    toggling.value.delete(item.id)
  }
}

// Items whose "buy" / "I'm out" request is in flight.
const promoting = ref(new Set<string>())

// Move an item the pantry covers to the items to buy (one pack, or the
// shortfall); `outOfStock` first sets its pantry stock to zero.
async function buyCovered(item: any, outOfStock = false) {
  if (!canEdit.value || promoting.value.has(item.id)) return
  errorMsg.value = ''
  promoting.value.add(item.id)
  try {
    await $fetch(`/api/shopping-list/${item.id}`, {
      method: 'PATCH',
      body: outOfStock ? { buy: true, outOfStock: true } : { buy: true },
    })
    await refresh()
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('common.somethingWrong')
  } finally {
    promoting.value.delete(item.id)
  }
}

async function remove(id: string) {
  errorMsg.value = ''
  list.value = (list.value as any[]).filter((i) => i.id !== id)
  try {
    await $fetch(`/api/shopping-list/${id}`, { method: 'DELETE' })
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('common.somethingWrong')
    await refresh()
  }
}

const clearing = ref(false)

async function removeAll() {
  if (!confirm(t('shoppingList.confirmDeleteAll'))) return
  errorMsg.value = ''
  clearing.value = true
  try {
    await $fetch('/api/shopping-list', { method: 'DELETE' })
    await refresh()
  } catch (err) {
    const { statusMessage, message } = err as { statusMessage?: string; message?: string }
    errorMsg.value = statusMessage || message || t('common.somethingWrong')
  } finally {
    clearing.value = false
  }
}
</script>

<template>
  <div class="space-y-4 sm:space-y-6">
    <!-- Mobile-first: this page is mostly used on a phone in the shop, so the
         list comes first with large tap targets and a sticky summary bar, while
         planning tools (generate from recipes) sit below it. -->
    <div class="flex items-end justify-between gap-3">
      <div class="min-w-0">
        <h1 class="text-2xl font-bold text-slate-900">{{ t('shoppingList.title') }}</h1>
        <p class="mt-1 hidden text-slate-500 sm:block">
          {{ t('shoppingList.subtitle') }}
        </p>
      </div>
      <span v-if="shoppable > 0" class="shrink-0 text-sm font-medium text-slate-500">
        {{ t('shoppingList.progress', { done: inCart.length, total: shoppable }) }}
      </span>
    </div>

    <p v-if="!canEdit" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
      {{ t('house.viewerReadonly') }}
    </p>

    <!-- Quick add: something forgotten is often noticed in the shop itself. -->
    <form
      v-if="canEdit"
      class="card grid grid-cols-[4.5rem_minmax(0,1fr)_auto] gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_5rem_8rem_auto] sm:p-4"
      :aria-label="t('shoppingList.addItem')"
      @submit.prevent="addItem"
    >
      <div class="col-span-3 sm:col-span-1">
        <label class="sr-only" for="item-name">{{ t('common.name') }}</label>
        <input
          id="item-name"
          v-model="newItem.name"
          class="input"
          list="shopping-item-names"
          autocomplete="off"
          enterkeyhint="done"
          :placeholder="t('shoppingList.itemNamePlaceholder')"
        />
        <datalist id="shopping-item-names">
          <option v-for="name in ingredientNames" :key="name" :value="name" />
        </datalist>
      </div>
      <div>
        <label class="sr-only" for="item-qty">{{ t('common.qty') }}</label>
        <input
          id="item-qty"
          v-model.number="newItem.quantity"
          type="number"
          inputmode="decimal"
          step="any"
          min="0"
          class="input text-right"
          :placeholder="t('common.qty')"
        />
      </div>
      <div>
        <label class="sr-only" for="item-unit">{{ t('common.unit') }}</label>
        <UnitInput v-model="newItem.unit" input-id="item-unit" />
      </div>
      <button
        type="submit"
        class="btn-primary h-full"
        :disabled="adding || !newItem.name.trim()"
        :aria-busy="adding"
      >
        <span v-if="!adding" class="text-lg leading-none sm:hidden" aria-hidden="true">＋</span>
        <span class="sr-only sm:not-sr-only">{{ t('shoppingList.addToList') }}</span>
      </button>
    </form>

    <p v-if="errorMsg" role="alert" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
      {{ errorMsg }}
    </p>

    <p v-if="pending" class="flex items-center gap-2 text-slate-500">
      <span class="spinner" aria-hidden="true" />{{ t('common.loading') }}
    </p>

    <div v-else-if="list.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">🛒</div>
      <p class="mt-2">{{ t('shoppingList.empty') }}</p>
    </div>

    <template v-else>
      <section class="card overflow-hidden p-0">
        <h2 class="sr-only">{{ t('shoppingList.toBuy') }}</h2>
        <p v-if="toBuy.length === 0" class="px-4 py-6 text-center font-medium text-emerald-700">
          {{ inCart.length > 0 ? t('shoppingList.allBought') : t('shoppingList.nothingToBuy') }}
        </p>
        <template v-else>
          <div
            v-for="(group, gi) in toBuyGroups"
            :key="group.key"
            :class="gi > 0 ? 'border-t border-slate-200' : ''"
          >
            <h3
              v-if="showCategoryHeadings"
              class="flex items-center gap-2 bg-slate-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              <span aria-hidden="true">{{
                CATEGORY_ICONS[group.key as keyof typeof CATEGORY_ICONS]
              }}</span>
              {{ t(`categories.${group.key}`) }}
              <span class="font-medium normal-case tracking-normal text-slate-400">{{
                group.items.length
              }}</span>
            </h3>
            <ul class="divide-y divide-slate-100">
              <li v-for="item in group.items" :key="item.id" class="flex items-center gap-2 pr-2">
                <label
                  class="relative flex min-h-[3.75rem] min-w-0 flex-1 items-center gap-3 py-3 pl-4 active:bg-slate-50"
                  :class="canEdit ? 'cursor-pointer' : 'cursor-default'"
                >
                  <input
                    type="checkbox"
                    class="peer sr-only"
                    :checked="item.checked"
                    :disabled="!canEdit"
                    @change="toggleChecked(item)"
                  />
                  <span
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 bg-white transition peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50"
                    aria-hidden="true"
                  />
                  <span class="flex min-w-0 flex-col">
                    <span class="break-words text-base font-medium leading-snug text-slate-900">
                      {{ ingredientName(item) }}
                      <span
                        v-if="item.source === 'manual'"
                        class="ml-1 rounded-full bg-slate-100 px-2 py-0.5 align-middle text-xs font-medium text-slate-500"
                      >
                        {{ t('shoppingList.manualTag') }}
                      </span>
                    </span>
                    <span v-if="needLine(item)" class="mt-0.5 text-xs text-slate-500">{{
                      needLine(item)
                    }}</span>
                    <span
                      v-if="item.recipes?.length || item.snackWeeks?.length"
                      class="mt-0.5 line-clamp-2 text-xs text-slate-400"
                    >
                      {{ t('shoppingList.forRecipes') }}
                      <template v-for="(r, i) in item.recipes" :key="r.id">
                        <NuxtLink
                          :to="`/recipes/${r.id}`"
                          class="hover:text-emerald-600 hover:underline"
                          @click.stop
                          >{{ r.title }}</NuxtLink><template
                          v-if="i < item.recipes.length - 1 || item.snackWeeks?.length"
                          >,
                        </template>
                      </template>
                      <NuxtLink
                        v-if="item.snackWeeks?.length"
                        :to="{ path: '/meal-plan', query: { start: item.snackWeeks[0] } }"
                        class="hover:text-emerald-600 hover:underline"
                        @click.stop
                        >🍎
                        {{ t('shoppingList.forSnacks', { weeks: snackWeeksText(item) }) }}</NuxtLink
                      >
                    </span>
                  </span>
                </label>

                <div class="flex shrink-0 flex-col items-end gap-0.5 py-2">
                  <!-- Sold in packs: step whole packs instead of typing grams. -->
                  <div v-if="canEdit && packCount(item) !== null" class="flex items-center gap-1">
                    <button
                      type="button"
                      class="btn-secondary h-8 w-8 shrink-0 p-0 text-base"
                      :aria-label="`${t('shoppingList.onePackLess')}: ${ingredientName(item)}`"
                      :disabled="packCount(item)! <= 1"
                      @click="stepPacks(item, -1)"
                    >
                      −
                    </button>
                    <span
                      class="min-w-[4.5rem] whitespace-nowrap text-center text-sm font-medium tabular-nums text-slate-800"
                      aria-live="polite"
                    >
                      {{ buyText(item) }}
                    </span>
                    <button
                      type="button"
                      class="btn-secondary h-8 w-8 shrink-0 p-0 text-base"
                      :aria-label="`${t('shoppingList.onePackMore')}: ${ingredientName(item)}`"
                      @click="stepPacks(item, 1)"
                    >
                      +
                    </button>
                  </div>
                  <div v-else-if="canEdit" class="flex items-center gap-1">
                    <input
                      v-model.number="item.quantity"
                      type="number"
                      inputmode="decimal"
                      step="any"
                      min="0"
                      class="input w-16 px-2 py-1.5 text-right"
                      :aria-label="`${t('common.qty')}: ${ingredientName(item)}`"
                      :placeholder="t('common.qty')"
                      @change="updateQuantity(item)"
                    />
                    <span class="w-9 truncate text-sm text-slate-500">{{
                      unitLabel(item.unit)
                    }}</span>
                  </div>
                  <span v-else class="text-sm text-slate-600">{{ buyText(item) }}</span>
                  <span
                    class="text-xs"
                    :class="
                      itemCost(item) === null ? 'text-slate-300' : 'font-medium text-slate-600'
                    "
                    :title="itemCost(item) === null ? t('shoppingList.noPrice') : undefined"
                  >
                    {{ itemCost(item) === null ? '—' : formatAmount(itemCost(item)) }}
                  </span>
                </div>

                <button
                  v-if="canEdit"
                  type="button"
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-400"
                  :aria-label="`${t('common.delete')}: ${ingredientName(item)}`"
                  @click="remove(item.id)"
                >
                  ✕
                </button>
              </li>
            </ul>
          </div>
        </template>
      </section>

      <!-- In the cart (bought), collapsed by default to keep the screen short. -->
      <section v-if="inCart.length > 0" class="card overflow-hidden p-0">
        <button
          type="button"
          class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
          :aria-expanded="showCart"
          @click="showCart = !showCart"
        >
          <h2 class="font-semibold text-slate-700">
            ✓ {{ t('shoppingList.inCart') }}
            <span
              class="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"
              >{{ inCart.length }}</span
            >
          </h2>
          <span
            class="text-slate-400 transition"
            :class="showCart ? 'rotate-180' : ''"
            aria-hidden="true"
            >▾</span
          >
        </button>
        <ul v-if="showCart" class="divide-y divide-slate-100 border-t border-slate-100">
          <li v-for="item in inCart" :key="item.id" class="flex items-center gap-2 pr-2">
            <label
              class="relative flex min-h-[3.25rem] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 active:bg-slate-50"
              :class="canEdit ? 'cursor-pointer' : 'cursor-default'"
            >
              <input
                type="checkbox"
                class="peer sr-only"
                :checked="item.checked"
                :disabled="!canEdit"
                @change="toggleChecked(item)"
              />
              <span
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white transition peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50"
                aria-hidden="true"
                >✓</span
              >
              <span class="min-w-0 break-words text-slate-400 line-through">{{
                ingredientName(item)
              }}</span>
            </label>
            <div class="flex shrink-0 flex-col items-end text-xs text-slate-400">
              <span>{{ buyText(item) }}</span>
              <span v-if="itemCost(item) !== null">{{ formatAmount(itemCost(item)) }}</span>
            </div>
            <button
              v-if="canEdit"
              type="button"
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-400"
              :aria-label="`${t('common.delete')}: ${ingredientName(item)}`"
              @click="remove(item.id)"
            >
              ✕
            </button>
          </li>
        </ul>
      </section>

      <!-- Running low: the pantry covers the recipes, but barely. Kept in view
           so "grab another bottle" is one tap. -->
      <section v-if="runningLow.length > 0" class="card overflow-hidden p-0 ring-1 ring-amber-200">
        <div class="border-b border-amber-100 bg-amber-50 px-4 py-2.5">
          <h2 class="font-semibold text-amber-900">
            {{ t('shoppingList.runningLow') }}
            <span
              class="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
              >{{ runningLow.length }}</span
            >
          </h2>
          <p class="text-xs text-amber-800/80">{{ t('shoppingList.runningLowHint') }}</p>
        </div>
        <ul class="divide-y divide-slate-100">
          <CoveredListItem
            v-for="item in runningLow"
            :key="item.id"
            tone="low"
            :name="ingredientName(item)"
            :detail="needLine(item)"
            :buy-label="coveredBuyLabel(item)"
            :can-edit="canEdit"
            :busy="promoting.has(item.id)"
            @buy="buyCovered(item)"
            @out="buyCovered(item, true)"
          />
        </ul>
      </section>

      <!-- Already at home: the pantry covers these, greyed out at the bottom. -->
      <section v-if="atHome.length > 0" class="card overflow-hidden bg-slate-50 p-0">
        <button
          type="button"
          class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
          :aria-expanded="showAtHome"
          @click="showAtHome = !showAtHome"
        >
          <h2 class="font-semibold text-slate-500">
            {{ t('shoppingList.atHome') }}
            <span
              class="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600"
              >{{ atHome.length }}</span
            >
          </h2>
          <span
            class="text-slate-400 transition"
            :class="showAtHome ? 'rotate-180' : ''"
            aria-hidden="true"
            >▾</span
          >
        </button>
        <p v-if="showAtHome" class="-mt-1.5 px-4 pb-2.5 text-xs text-slate-400">
          {{ t('shoppingList.atHomeHint') }}
        </p>
        <ul v-if="showAtHome" class="divide-y divide-slate-200/70 border-t border-slate-200/70">
          <CoveredListItem
            v-for="item in atHome"
            :key="item.id"
            tone="home"
            :name="ingredientName(item)"
            :detail="needLine(item)"
            :buy-label="coveredBuyLabel(item)"
            :can-edit="canEdit"
            :busy="promoting.has(item.id)"
            @buy="buyCovered(item)"
            @out="buyCovered(item, true)"
          />
        </ul>
      </section>

      <div v-if="canEdit" class="flex flex-wrap items-center justify-between gap-3 px-1">
        <p class="text-xs text-slate-400">{{ t('shoppingList.addedToStockHint') }}</p>
        <button
          type="button"
          class="text-sm font-medium text-red-600 hover:underline disabled:opacity-50"
          :disabled="clearing"
          :aria-busy="clearing"
          @click="removeAll"
        >
          {{ t('shoppingList.deleteAll') }}
        </button>
      </div>

      <!-- Sticky summary: stays in reach of the thumb while scrolling. -->
      <div
        class="sticky bottom-0 z-10 -mx-4 border-t border-slate-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_12px_-6px_rgba(15,23,42,0.15)] backdrop-blur sm:bottom-4 sm:mx-0 sm:rounded-2xl sm:border sm:pb-3"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="font-semibold text-slate-900">
              💰
              {{
                costSummary.hasChecked
                  ? t('shoppingList.leftToBuy', { amount: formatAmount(costSummary.remaining) })
                  : t('shoppingList.expectedTotal', { amount: formatAmount(costSummary.total) })
              }}
            </p>
            <p class="truncate text-xs text-slate-500">
              <template v-if="costSummary.hasChecked">
                {{ t('shoppingList.expectedTotal', { amount: formatAmount(costSummary.total) }) }}
              </template>
              <template v-if="costSummary.hasChecked && costSummary.unpriced > 0"> · </template>
              <template v-if="costSummary.unpriced > 0">
                {{ t('shoppingList.unpriced', { count: costSummary.unpriced }) }}
              </template>
            </p>
          </div>
          <span class="shrink-0 text-sm font-semibold text-emerald-700"
            >{{ inCart.length }}/{{ shoppable }}</span
          >
        </div>
        <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div
            class="h-full rounded-full bg-emerald-500 transition-all"
            :style="{ width: `${progress}%` }"
          />
        </div>
      </div>
    </template>

    <!-- Planning: filling the list is done at home, not in the shop. Two
         sources: saved recipes, or a week's snacks & treats from the meal plan. -->
    <details v-if="canEdit" class="card group p-0" :open="list.length === 0">
      <summary
        class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold text-slate-900 sm:px-5 [&::-webkit-details-marker]:hidden"
      >
        {{ t('shoppingList.generateFrom') }}
        <span class="text-slate-400 transition group-open:rotate-180" aria-hidden="true">▾</span>
      </summary>
      <div class="border-t border-slate-100 px-4 pt-3 sm:px-5">
        <div
          role="tablist"
          :aria-label="t('shoppingList.generateFrom')"
          class="flex gap-1 border-b border-slate-100"
        >
          <button
            v-for="tab in ['recipes', 'snacks'] as const"
            :id="`plan-tab-${tab}`"
            :key="tab"
            type="button"
            role="tab"
            class="-mb-px flex-1 border-b-2 px-3 py-2 text-sm font-medium transition sm:flex-none"
            :class="
              planSource === tab
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            "
            :aria-selected="planSource === tab"
            :aria-controls="`plan-panel-${tab}`"
            @click="planSource = tab"
          >
            {{
              tab === 'recipes'
                ? `🍲 ${t('shoppingList.tabRecipes')}`
                : `🍎 ${t('shoppingList.tabSnacks')}`
            }}
          </button>
        </div>
      </div>
      <div
        v-if="planSource === 'snacks'"
        id="plan-panel-snacks"
        role="tabpanel"
        aria-labelledby="plan-tab-snacks"
        class="px-4 py-4 sm:px-5"
      >
        <ShoppingSnacksPanel :list="list" @added="refresh" />
      </div>
      <div
        v-else
        id="plan-panel-recipes"
        role="tabpanel"
        aria-labelledby="plan-tab-recipes"
        class="space-y-3 px-4 py-4 sm:px-5"
      >
        <p class="text-sm text-slate-500 sm:hidden">{{ t('shoppingList.subtitle') }}</p>
        <p v-if="recipes.length === 0" class="text-sm text-slate-500">
          {{ t('shoppingList.addRecipesFirst') }}
        </p>
        <div v-else class="flex flex-wrap gap-2">
          <button
            v-for="r in recipes"
            :key="r.id"
            type="button"
            class="rounded-full px-3 py-2 text-sm font-medium transition"
            :class="
              selected.includes(r.id)
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            "
            :aria-pressed="selected.includes(r.id)"
            @click="toggleSelect(r.id)"
          >
            {{ r.title }}
            <span v-if="recipesOnList.has(r.id)" class="ml-0.5 whitespace-nowrap text-xs opacity-70"
              >· {{ t('shoppingList.onList') }}</span
            >
          </button>
        </div>
        <template v-if="hasRecipeItems">
          <fieldset class="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:inline-grid">
            <legend class="sr-only">{{ t('shoppingList.modeLabel') }}</legend>
            <label
              v-for="opt in ['append', 'replace'] as const"
              :key="opt"
              class="flex cursor-pointer items-center justify-center rounded-lg px-2 py-2 text-center text-sm font-medium leading-tight transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-500"
              :class="
                mode === opt
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              "
            >
              <input
                v-model="mode"
                type="radio"
                name="generate-mode"
                :value="opt"
                class="sr-only"
              />
              {{ opt === 'append' ? t('shoppingList.addToList') : t('shoppingList.replaceList') }}
            </label>
          </fieldset>
          <p class="text-xs text-slate-500">
            {{
              mode === 'append'
                ? t('shoppingList.appendHint')
                : hasSnackItems
                  ? t('shoppingList.replaceHintSnacks')
                  : t('shoppingList.replaceHint')
            }}
          </p>
        </template>
        <button
          class="w-full sm:w-auto"
          :class="hasRecipeItems && mode === 'replace' ? 'btn-danger' : 'btn-primary'"
          :disabled="generating || selected.length === 0"
          :aria-busy="generating"
          @click="generate"
        >
          <template v-if="generating">{{ t('shoppingList.generating') }}</template>
          <template v-else-if="!hasRecipeItems">{{ t('shoppingList.generateList') }}</template>
          <template v-else-if="mode === 'append'">{{ t('shoppingList.addToList') }}</template>
          <template v-else>{{ t('shoppingList.replaceList') }}</template>
          <span v-if="selected.length > 0 && !generating" class="opacity-80"
            >({{ selected.length }})</span
          >
        </button>
      </div>
    </details>
  </div>
</template>
