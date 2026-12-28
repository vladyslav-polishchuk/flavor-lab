<script setup lang="ts">
import { SNACK_KIND_ICONS, type SnackKind } from '~/utils/pantry'
import type { NameTranslations } from '#shared/utils/locales'

// "Snacks & treats" tab of the shopping list's planning card: puts what the
// meal plan's Snack & treat slot holds for one week onto the list in one go.
// The week's planned products (and snack-slot recipes such as a homemade
// cake) are summed per product: "5 servings · 150 g", with the days they're
// planned on. Everything not yet on the list starts picked, so the common
// case is one tap; amounts are added to the list, never replace it.

interface ListItem {
  ingredientId: string
  checked: boolean
  snackWeeks?: string[]
  recipes?: Array<{ id: string }>
}

interface PlanEntry {
  date: string
  meal: string
  recipe: { id: string; title: string } | null
  ingredient: {
    id: string
    name: string
    translations?: NameTranslations
    icon: string | null
    snackKind: SnackKind | null
    inStock: boolean
  } | null
  quantity: number | null
  unit: string | null
  estimatedCost: number | null
  leftoverOf: { id: string } | null
}

type Status = 'onList' | 'bought' | null

interface Row {
  key: string
  kind: 'product' | 'recipe'
  id: string
  name: string
  icon: string
  tone: SnackKind | 'recipe'
  servings: number
  /** Planned amount per unit ("150 g"); empty when servings have no amount. */
  amounts: Map<string, number>
  perDay: Map<string, number>
  cost: number | null
  inStock: boolean
  status: Status
}

const props = defineProps<{ list: ListItem[] }>()
const emit = defineEmits<{ added: [] }>()

const { t, locale } = useI18n()
const { ingredientName } = useIngredientName()
const { format } = useCurrency()
const { unitLabel } = useUnits()

const today = toIsoDate(new Date())
const thisMonday = mondayOf(new Date())
const nextMonday = addDaysIso(thisMonday, 7)

// This week counts from today on (what's past is eaten); next week in full.
const weeks = [
  { key: 'this' as const, monday: thisMonday, from: today, to: addDaysIso(thisMonday, 6) },
  { key: 'next' as const, monday: nextMonday, from: nextMonday, to: addDaysIso(nextMonday, 6) },
]
const weekKey = ref<'this' | 'next'>('this')
const week = computed(() => weeks.find((w) => w.key === weekKey.value)!)
// Until the user picks a week themselves, open on next week when this one
// has nothing left (e.g. shopping on Sunday for the week ahead).
const weekPicked = ref(false)

const {
  data: entries,
  pending,
  error: loadError,
} = useFetch<PlanEntry[]>('/api/meal-plan', {
  query: { from: today, to: weeks[1]!.to },
  default: () => [],
  lazy: true,
})

// Leftovers of a dish cooked earlier need no shopping.
const snackEntries = computed(() =>
  entries.value.filter(
    (e) => e.meal === 'snack' && !e.leftoverOf && (e.ingredient !== null || e.recipe !== null),
  ),
)
const inWeek = (w: (typeof weeks)[number]) =>
  snackEntries.value.filter((e) => e.date >= w.from && e.date <= w.to)
const weekCounts = computed(() => Object.fromEntries(weeks.map((w) => [w.key, inWeek(w).length])))

watch(
  weekCounts,
  (counts) => {
    if (!weekPicked.value && counts.this === 0 && (counts.next ?? 0) > 0) weekKey.value = 'next'
  },
  { immediate: true },
)

function pickWeek(key: 'this' | 'next') {
  weekPicked.value = true
  weekKey.value = key
  doneMsg.value = ''
}

// Is it already on the list for this week? Products are matched by the week
// they were added for; snack-slot recipes like on the Recipes tab.
function statusOf(kind: Row['kind'], id: string, monday: string): Status {
  const items =
    kind === 'product'
      ? props.list.filter((i) => i.ingredientId === id && i.snackWeeks?.includes(monday))
      : props.list.filter((i) => i.recipes?.some((r) => r.id === id))
  if (items.some((i) => !i.checked)) return 'onList'
  return kind === 'product' && items.length > 0 ? 'bought' : null
}

const TONE_ORDER: Record<Row['tone'], number> = { snack: 0, treat: 1, recipe: 2 }

const rows = computed<Row[]>(() => {
  const byKey = new Map<string, Row>()
  for (const e of inWeek(week.value)) {
    const kind = e.ingredient ? 'product' : 'recipe'
    const id = e.ingredient?.id ?? e.recipe!.id
    const key = `${kind}:${id}`
    let row = byKey.get(key)
    if (!row) {
      const tone: Row['tone'] = e.ingredient ? (e.ingredient.snackKind ?? 'snack') : 'recipe'
      row = {
        key,
        kind,
        id,
        name: e.ingredient ? ingredientName(e.ingredient) : e.recipe!.title,
        icon: e.ingredient ? e.ingredient.icon || SNACK_KIND_ICONS[tone as SnackKind] : '🍰',
        tone,
        servings: 0,
        amounts: new Map(),
        perDay: new Map(),
        cost: null,
        inStock: !!e.ingredient?.inStock,
        status: statusOf(kind, id, week.value.monday),
      }
      byKey.set(key, row)
    }
    row.servings += 1
    row.perDay.set(e.date, (row.perDay.get(e.date) ?? 0) + 1)
    if (typeof e.quantity === 'number') {
      const unit = e.unit ?? 'pieces'
      row.amounts.set(unit, (row.amounts.get(unit) ?? 0) + e.quantity)
    }
    if (typeof e.estimatedCost === 'number') row.cost = (row.cost ?? 0) + e.estimatedCost
  }
  return [...byKey.values()].sort(
    (a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || a.name.localeCompare(b.name),
  )
})

// Picked rows. Reset to "everything not on the list yet" whenever the week or
// what's on the list changes, but not on unrelated list edits.
const selected = ref(new Set<string>())
const rowsSignature = computed(
  () => `${week.value.key}|${rows.value.map((r) => `${r.key}:${r.status}`).join(',')}`,
)
watch(
  rowsSignature,
  () => {
    selected.value = new Set(rows.value.filter((r) => r.status === null).map((r) => r.key))
  },
  { immediate: true },
)

function toggle(key: string) {
  const next = new Set(selected.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  selected.value = next
}

const allSelected = computed(
  () => rows.value.length > 0 && rows.value.every((r) => selected.value.has(r.key)),
)
function toggleAll() {
  selected.value = allSelected.value ? new Set() : new Set(rows.value.map((r) => r.key))
}

// Adding a row that's already on the list doubles its amount: say so.
const pickedAgain = computed(
  () => rows.value.filter((r) => r.status === 'onList' && selected.value.has(r.key)).length,
)

// --- Formatting -----------------------------------------------------------------

const dayMonthFmt = computed(
  () => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short' }),
)
const narrowFmt = computed(() => new Intl.DateTimeFormat(locale.value, { weekday: 'narrow' }))
const longFmt = computed(() => new Intl.DateTimeFormat(locale.value, { weekday: 'long' }))
const formatRange = (from: string, to: string) =>
  from === to
    ? dayMonthFmt.value.format(parseIsoDate(from)!)
    : dayMonthFmt.value.formatRange(parseIsoDate(from)!, parseIsoDate(to)!)

function amountText(row: Row): string {
  return [...row.amounts]
    .map(([unit, q]) =>
      `${q.toLocaleString(locale.value, { maximumFractionDigits: 2 })} ${unitLabel(unit)}`.trim(),
    )
    .join(' + ')
}

function detailText(row: Row): string {
  const parts = [t('shoppingList.snackServings', { count: row.servings })]
  const amount = amountText(row)
  if (amount) parts.push(amount)
  if (row.cost !== null) parts.push(`≈ ${format(row.cost)}`)
  return parts.join(' · ')
}

// The week's seven days, with how often the row is planned on each.
function strip(row: Row) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDaysIso(week.value.monday, i)
    const date = parseIsoDate(day)!
    return {
      day,
      label: narrowFmt.value.format(date),
      name: longFmt.value.format(date),
      count: row.perDay.get(day) ?? 0,
      past: day < week.value.from,
    }
  })
}

const plannedOn = (row: Row) =>
  strip(row)
    .filter((d) => d.count > 0)
    .map((d) => d.name)
    .join(', ')

const TONE_CLASSES: Record<Row['tone'], string> = {
  snack: 'bg-emerald-100 text-emerald-800',
  treat: 'bg-amber-100 text-amber-800',
  recipe: 'bg-sky-100 text-sky-800',
}

// --- Adding ---------------------------------------------------------------------

const adding = ref(false)
const errorMsg = ref('')
const doneMsg = ref('')

async function add() {
  const picked = rows.value.filter((r) => selected.value.has(r.key))
  if (picked.length === 0) return
  errorMsg.value = ''
  doneMsg.value = ''
  adding.value = true
  try {
    const result = await $fetch<{ count: number; updated: number; covered: number }>(
      '/api/shopping-list/generate',
      {
        method: 'POST',
        body: {
          snacks: {
            from: week.value.from,
            to: week.value.to,
            ingredientIds: picked.filter((r) => r.kind === 'product').map((r) => r.id),
            recipeIds: picked.filter((r) => r.kind === 'recipe').map((r) => r.id),
          },
        },
      },
    )
    const changed = result.count + result.updated
    doneMsg.value = [
      t('shoppingList.snacksAdded', { count: changed }),
      result.covered > 0 ? t('shoppingList.snacksAtHome', { count: result.covered }) : '',
    ]
      .filter(Boolean)
      .join(' · ')
    emit('added')
  } catch (err: any) {
    errorMsg.value =
      err?.data?.statusMessage ||
      err?.statusMessage ||
      err?.message ||
      t('shoppingList.couldNotGenerate')
  } finally {
    adding.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <fieldset class="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
      <legend class="sr-only">{{ t('shoppingList.snacksWeek') }}</legend>
      <label
        v-for="w in weeks"
        :key="w.key"
        class="flex cursor-pointer flex-col items-center justify-center rounded-lg px-2 py-1.5 text-center leading-tight transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-500"
        :class="
          weekKey === w.key
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        "
      >
        <input
          type="radio"
          name="snack-week"
          class="sr-only"
          :value="w.key"
          :checked="weekKey === w.key"
          @change="pickWeek(w.key)"
        />
        <span class="text-sm font-medium">
          {{ w.key === 'this' ? t('shoppingList.thisWeek') : t('shoppingList.nextWeek') }}
          <span
            v-if="!pending && weekCounts[w.key]"
            class="ml-0.5 rounded-full bg-emerald-50 px-1.5 text-xs font-semibold text-emerald-700"
            >{{ weekCounts[w.key] }}</span
          >
        </span>
        <span class="text-xs text-slate-500">{{ formatRange(w.from, w.to) }}</span>
      </label>
    </fieldset>

    <p v-if="pending" class="flex items-center gap-2 text-sm text-slate-500">
      <span class="spinner" aria-hidden="true" />{{ t('common.loading') }}
    </p>
    <p v-else-if="loadError" class="text-sm text-red-600">{{ t('common.somethingWrong') }}</p>

    <!-- Nothing planned: point straight at that week in the meal plan. -->
    <div
      v-else-if="rows.length === 0"
      class="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center"
    >
      <p class="text-sm text-slate-500">{{ t('shoppingList.noSnacksPlanned') }}</p>
      <NuxtLink
        :to="{
          path: '/meal-plan',
          query: week.monday === thisMonday ? {} : { start: week.monday },
        }"
        class="btn-secondary mt-3 inline-flex"
      >
        🍎 {{ t('shoppingList.planSnacks') }}
      </NuxtLink>
    </div>

    <template v-else>
      <div class="flex items-center justify-between gap-3 text-xs">
        <button
          type="button"
          class="font-medium text-emerald-700 hover:underline"
          @click="toggleAll"
        >
          {{ allSelected ? t('shoppingList.selectNone') : t('shoppingList.selectAll') }}
        </button>
        <NuxtLink
          :to="{
            path: '/meal-plan',
            query: week.monday === thisMonday ? {} : { start: week.monday },
          }"
          class="text-slate-500 hover:text-emerald-700 hover:underline"
        >
          {{ t('shoppingList.editInMealPlan') }} →
        </NuxtLink>
      </div>

      <ul class="divide-y divide-slate-100 overflow-hidden rounded-xl ring-1 ring-slate-200">
        <li v-for="row in rows" :key="row.key">
          <label
            class="flex cursor-pointer items-center gap-3 px-3 py-2.5 transition active:bg-slate-50"
            :class="selected.has(row.key) ? 'bg-white' : 'bg-slate-50/60'"
          >
            <input
              type="checkbox"
              class="h-5 w-5 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              :checked="selected.has(row.key)"
              @change="toggle(row.key)"
            />
            <span class="text-2xl leading-none" aria-hidden="true">{{ row.icon }}</span>
            <span class="flex min-w-0 flex-1 flex-col gap-1">
              <span class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span class="break-words font-medium leading-snug text-slate-900">{{
                  row.name
                }}</span>
                <span
                  v-if="row.status"
                  class="rounded-full px-2 py-0.5 text-xs font-medium"
                  :class="
                    row.status === 'onList'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  "
                >
                  {{
                    row.status === 'onList'
                      ? t('shoppingList.onList')
                      : t('shoppingList.alreadyBought')
                  }}
                </span>
                <span
                  v-else-if="row.inStock"
                  class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500"
                  :title="t('shoppingList.someAtHomeHint')"
                >
                  {{ t('shoppingList.someAtHome') }}
                </span>
              </span>
              <span class="text-xs text-slate-500">{{ detailText(row) }}</span>
            </span>
            <!-- Mini week: which days it's planned on (count when more than once). -->
            <span class="flex shrink-0 gap-0.5" :title="plannedOn(row)">
              <span class="sr-only">{{
                t('shoppingList.plannedOn', { days: plannedOn(row) })
              }}</span>
              <span
                v-for="d in strip(row)"
                :key="d.day"
                aria-hidden="true"
                class="flex h-5 w-4 items-center justify-center rounded text-[10px] font-semibold uppercase sm:w-5"
                :class="
                  d.count > 0
                    ? TONE_CLASSES[row.tone]
                    : d.past
                      ? 'text-slate-200'
                      : 'bg-slate-50 text-slate-300'
                "
                >{{ d.count > 1 ? d.count : d.label }}</span
              >
            </span>
          </label>
        </li>
      </ul>

      <p v-if="pickedAgain > 0" class="text-xs text-amber-700">
        {{ t('shoppingList.snacksPickedAgain', { count: pickedAgain }) }}
      </p>
      <p v-else class="text-xs text-slate-500">{{ t('shoppingList.snacksHint') }}</p>

      <button
        type="button"
        class="btn-primary w-full sm:w-auto"
        :disabled="adding || selected.size === 0"
        :aria-busy="adding"
        @click="add"
      >
        <template v-if="adding">{{ t('shoppingList.generating') }}</template>
        <template v-else>{{ t('shoppingList.addSnacks', { count: selected.size }) }}</template>
      </button>
    </template>

    <p
      v-if="doneMsg"
      role="status"
      class="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
    >
      ✓ {{ doneMsg }}
    </p>
    <p v-if="errorMsg" role="alert" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {{ errorMsg }}
    </p>
  </div>
</template>
