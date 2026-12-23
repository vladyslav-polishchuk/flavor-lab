<script setup lang="ts">
// Two-week meal plan: 14 days × breakfast / lunch / dinner / snack & treat.
// Each slot holds any number of dishes (saved recipes or free-text notes). The
// snack slot says what kind of snack the day has and which treat is allowed;
// its picker offers quick presets for both. The visible period
// always starts on a Monday and lives in `?start=YYYY-MM-DD`, so it can be
// bookmarked and the browser back button walks through periods.

type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'

interface MealPlanEntry {
  id: string
  date: string
  meal: Meal
  position: number
  note: string | null
  recipe: { id: string; title: string; imageUrl: string | null; cookingTimeMinutes: number | null } | null
}

const DAYS = 14
const MEALS: Array<{ key: Meal; icon: string }> = [
  { key: 'breakfast', icon: '🍳' },
  { key: 'lunch', icon: '🍲' },
  { key: 'dinner', icon: '🍝' },
  { key: 'snack', icon: '🍎' },
]

// One-click choices for the snack slot, saved as notes ("🥜 Nuts").
const SNACK_PRESETS = [
  { key: 'nuts', icon: '🥜' },
  { key: 'fruit', icon: '🍎' },
  { key: 'berries', icon: '🫐' },
  { key: 'yogurt', icon: '🥛' },
  { key: 'veggies', icon: '🥕' },
  { key: 'cheese', icon: '🧀' },
]
const TREAT_PRESETS = [
  { key: 'iceCream', icon: '🍦' },
  { key: 'chips', icon: '🍟' },
  { key: 'chocolate', icon: '🍫' },
  { key: 'cookies', icon: '🍪' },
  { key: 'cake', icon: '🍰' },
  { key: 'popcorn', icon: '🍿' },
]

const { t, locale } = useI18n()
const { canEdit } = useHouse()
const { formatAmountCeil } = useCurrency()
const route = useRoute()
const router = useRouter()

const today = toIsoDate(new Date())
const currentMonday = mondayOf(new Date())

// Any date in `?start` snaps to its Monday so weeks always read Mon → Sun.
const start = computed(() => {
  const requested = parseIsoDate(route.query.start)
  return requested ? mondayOf(requested) : currentMonday
})
const end = computed(() => addDaysIso(start.value, DAYS - 1))

const {
  data: entries,
  pending,
  refresh,
  error: loadError,
} = await useFetch<MealPlanEntry[]>('/api/meal-plan', {
  query: { from: start, to: end },
  default: () => [],
  // Deep so optimistic moves (changing an entry's date/meal) re-render.
  deep: true,
})
const { data: recipes } = await useFetch('/api/recipes', { default: () => [] })

const errorMsg = ref('')
const infoMsg = ref('')
const busy = ref(false)

function fail(err: any) {
  errorMsg.value = err?.statusMessage || err?.data?.statusMessage || err?.message || t('mealPlan.couldNotSave')
}

// --- Period navigation ------------------------------------------------------

function goTo(newStart: string) {
  errorMsg.value = ''
  infoMsg.value = ''
  router.push({ query: newStart === currentMonday ? {} : { start: newStart } })
}

const weeks = computed(() =>
  [0, 1].map((w) => Array.from({ length: 7 }, (_, i) => addDaysIso(start.value, w * 7 + i))),
)

// --- Formatting (follows the selected UI language) ---------------------------

const weekdayFmt = computed(() => new Intl.DateTimeFormat(locale.value, { weekday: 'short' }))
const dayMonthFmt = computed(() => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short' }))
const longFmt = computed(
  () => new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long' }),
)
const rangeFmt = computed(
  () => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short', year: 'numeric' }),
)

const weekday = (day: string) => weekdayFmt.value.format(parseIsoDate(day)!)
const dayMonth = (day: string) => dayMonthFmt.value.format(parseIsoDate(day)!)
const formatRange = (from: string, to: string) =>
  rangeFmt.value.formatRange(parseIsoDate(from)!, parseIsoDate(to)!)

// --- Slots ------------------------------------------------------------------

const slotKey = (day: string, meal: Meal) => `${day}|${meal}`

const bySlot = computed(() => {
  const map = new Map<string, MealPlanEntry[]>()
  for (const e of entries.value) {
    const key = slotKey(e.date, e.meal)
    const list = map.get(key) ?? []
    list.push(e)
    map.set(key, list)
  }
  for (const list of map.values()) list.sort((a, b) => a.position - b.position)
  return map
})

const slot = (day: string, meal: Meal) => bySlot.value.get(slotKey(day, meal)) ?? []

const plannedSlots = computed(() => bySlot.value.size)
const totalSlots = DAYS * MEALS.length

// Recipes still ahead of us (today included), once per planned occurrence.
const upcomingRecipeIds = computed(() =>
  entries.value.filter((e) => e.recipe && e.date >= today).map((e) => e.recipe!.id),
)

// How often each recipe already appears in the visible two weeks (shown in the picker).
const plannedCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const e of entries.value) {
    if (e.recipe) counts[e.recipe.id] = (counts[e.recipe.id] ?? 0) + 1
  }
  return counts
})

// --- Estimated cost -----------------------------------------------------------

// Average month length, to scale the two-week total to a monthly figure.
const DAYS_PER_MONTH = 365.25 / 12

// Flat estimate for a meal slot nothing in it can price (empty, notes only, or
// recipes without ingredient prices): one meal for two people, in PLN.
const FALLBACK_MEAL_COST = 60

// Estimated cost of the visible two weeks, slot by slot: a slot with priced
// recipes costs the sum of their estimates (from pantry ingredient prices);
// every other slot costs FALLBACK_MEAL_COST.
const costSummary = computed(() => {
  const costById = new Map(recipes.value.map((r) => [r.id, r.estimatedCost]))
  let recipesTotal = 0
  let fallbackSlots = 0
  for (const day of weeks.value.flat()) {
    for (const m of MEALS) {
      let slotCost = 0
      let priced = false
      for (const e of slot(day, m.key)) {
        const cost = e.recipe ? costById.get(e.recipe.id) : null
        if (cost === null || cost === undefined) continue
        slotCost += cost
        priced = true
      }
      if (priced) recipesTotal += slotCost
      else fallbackSlots += 1
    }
  }
  const total = recipesTotal + fallbackSlots * FALLBACK_MEAL_COST
  return { total, monthly: (total / DAYS) * DAYS_PER_MONTH, recipesTotal, fallbackSlots }
})

const costTitle = computed(() =>
  [
    t('mealPlan.costRecipes', {
      count: totalSlots - costSummary.value.fallbackSlots,
      amount: formatAmountCeil(costSummary.value.recipesTotal),
    }),
    t('mealPlan.costFallback', {
      count: costSummary.value.fallbackSlots,
      amount: formatAmountCeil(FALLBACK_MEAL_COST),
    }),
    t('mealPlan.costHint'),
  ].join('\n'),
)

// --- Adding / removing ------------------------------------------------------

const picker = reactive({ open: false, date: today, meal: 'breakfast' as Meal })

function openPicker(date: string, meal: Meal) {
  errorMsg.value = ''
  picker.date = date
  picker.meal = meal
  picker.open = true
}

async function createEntry(date: string, meal: Meal, dish: { recipeId?: string; note?: string }) {
  const created = await $fetch<MealPlanEntry>('/api/meal-plan', {
    method: 'POST',
    body: { date, meal, ...dish },
  })
  entries.value = [...entries.value, created]
}

async function addFromPicker(dish: { recipeId?: string; note?: string }) {
  try {
    await createEntry(picker.date, picker.meal, dish)
    picker.open = false
  } catch (err) {
    fail(err)
    picker.open = false
  }
}

async function removeEntry(entry: MealPlanEntry) {
  errorMsg.value = ''
  entries.value = entries.value.filter((e) => e.id !== entry.id)
  try {
    await $fetch(`/api/meal-plan/${entry.id}`, { method: 'DELETE' })
  } catch (err) {
    fail(err)
    await refresh()
  }
}

// --- Drag & drop (native HTML5): drop moves, Alt/Ctrl/⌘ + drop copies --------

const dragging = ref<MealPlanEntry | null>(null)
const dropTarget = ref<string | null>(null)

const wantsCopy = (e: DragEvent) => e.altKey || e.ctrlKey || e.metaKey

function onDragStart(event: DragEvent, entry: MealPlanEntry) {
  dragging.value = entry
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copyMove'
    // Firefox only starts a drag when some data is set.
    event.dataTransfer.setData('text/plain', entry.recipe?.title ?? entry.note ?? '')
  }
}

function onDragOver(event: DragEvent, day: string, meal: Meal) {
  if (!dragging.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = wantsCopy(event) ? 'copy' : 'move'
  dropTarget.value = slotKey(day, meal)
}

function onDragLeave(event: DragEvent, day: string, meal: Meal) {
  const target = event.currentTarget as HTMLElement
  if (dropTarget.value === slotKey(day, meal) && !target.contains(event.relatedTarget as Node | null)) {
    dropTarget.value = null
  }
}

function onDragEnd() {
  dragging.value = null
  dropTarget.value = null
}

async function onDrop(event: DragEvent, day: string, meal: Meal) {
  event.preventDefault()
  const entry = dragging.value
  onDragEnd()
  if (!entry) return
  errorMsg.value = ''

  try {
    if (wantsCopy(event)) {
      await createEntry(day, meal, entry.recipe ? { recipeId: entry.recipe.id } : { note: entry.note! })
      return
    }
    if (entry.date === day && entry.meal === meal) return

    // Optimistic: show it in the new slot (last) right away.
    const last = slot(day, meal).at(-1)
    entry.date = day
    entry.meal = meal
    entry.position = (last?.position ?? -1) + 1
    await $fetch(`/api/meal-plan/${entry.id}`, { method: 'PATCH', body: { date: day, meal } })
  } catch (err) {
    fail(err)
    await refresh()
  }
}

// --- Period actions -----------------------------------------------------------

async function buildShoppingList() {
  const recipeIds = upcomingRecipeIds.value
  if (recipeIds.length === 0) return
  if (!confirm(t('mealPlan.confirmShopping', { count: recipeIds.length }))) return
  busy.value = true
  errorMsg.value = ''
  try {
    await $fetch('/api/shopping-list/generate', { method: 'POST', body: { recipeIds } })
    await navigateTo('/shopping-list')
  } catch (err) {
    fail(err)
  } finally {
    busy.value = false
  }
}

async function copyPrevious() {
  if (entries.value.length > 0 && !confirm(t('mealPlan.confirmCopy'))) return
  busy.value = true
  errorMsg.value = ''
  infoMsg.value = ''
  try {
    const { count } = await $fetch<{ count: number }>('/api/meal-plan/copy', {
      method: 'POST',
      body: { sourceFrom: addDaysIso(start.value, -DAYS), targetFrom: start.value, days: DAYS },
    })
    infoMsg.value = count > 0 ? t('mealPlan.copied', { count }) : t('mealPlan.nothingToCopy')
    await refresh()
  } catch (err) {
    fail(err)
  } finally {
    busy.value = false
  }
}

async function clearPeriod() {
  if (!confirm(t('mealPlan.confirmClear'))) return
  busy.value = true
  errorMsg.value = ''
  infoMsg.value = ''
  try {
    await $fetch('/api/meal-plan', { method: 'DELETE', query: { from: start.value, to: end.value } })
    entries.value = []
  } catch (err) {
    fail(err)
    await refresh()
  } finally {
    busy.value = false
  }
}

const pickerSubheading = computed(() => longFmt.value.format(parseIsoDate(picker.date)!))

const pickerPresets = computed(() =>
  picker.meal === 'snack'
    ? [
        {
          title: t('mealPlan.snackPresets'),
          items: SNACK_PRESETS.map((p) => `${p.icon} ${t(`mealPlan.snacks.${p.key}`)}`),
        },
        {
          title: t('mealPlan.treatPresets'),
          items: TREAT_PRESETS.map((p) => `${p.icon} ${t(`mealPlan.treats.${p.key}`)}`),
        },
      ]
    : [],
)
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">{{ t('mealPlan.title') }}</h1>
        <p class="mt-1 text-slate-500">{{ formatRange(start, end) }}</p>
      </div>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="btn-secondary px-3"
          :aria-label="t('mealPlan.prevPeriod')"
          :title="t('mealPlan.prevPeriod')"
          @click="goTo(addDaysIso(start, -DAYS))"
        >
          ‹
        </button>
        <button type="button" class="btn-secondary" :disabled="start === currentMonday" @click="goTo(currentMonday)">
          {{ t('mealPlan.todayButton') }}
        </button>
        <button
          type="button"
          class="btn-secondary px-3"
          :aria-label="t('mealPlan.nextPeriod')"
          :title="t('mealPlan.nextPeriod')"
          @click="goTo(addDaysIso(start, DAYS))"
        >
          ›
        </button>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div class="flex min-w-[12rem] flex-1 items-center gap-3">
        <div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div
            class="h-full rounded-full bg-emerald-500 transition-all"
            :style="{ width: `${(plannedSlots / totalSlots) * 100}%` }"
          />
        </div>
        <span class="shrink-0 text-sm text-slate-500">
          {{ t('mealPlan.plannedCount', { planned: plannedSlots, total: totalSlots }) }}
        </span>
      </div>
      <div
        class="flex shrink-0 cursor-help items-baseline gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-sm ring-1 ring-inset ring-emerald-200"
        :title="costTitle"
      >
        <span class="font-semibold text-emerald-800">
          💰 {{ t('mealPlan.monthlyCost', { amount: formatAmountCeil(costSummary.monthly) }) }}
        </span>
        <span class="text-xs text-emerald-700/70">
          · {{ t('mealPlan.periodCost', { amount: formatAmountCeil(costSummary.total) }) }}
        </span>
      </div>
      <div v-if="canEdit" class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="btn-primary"
          :disabled="busy || upcomingRecipeIds.length === 0"
          :title="upcomingRecipeIds.length === 0 ? t('mealPlan.noUpcoming') : ''"
          @click="buildShoppingList"
        >
          🛒 {{ t('mealPlan.buildShoppingList') }}
        </button>
        <button type="button" class="btn-secondary" :disabled="busy" @click="copyPrevious">
          {{ t('mealPlan.copyPrevious') }}
        </button>
        <button type="button" class="btn-danger" :disabled="busy || entries.length === 0" @click="clearPeriod">
          {{ t('mealPlan.clear') }}
        </button>
      </div>
    </div>

    <p v-if="!canEdit" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
      {{ t('house.viewerReadonly') }}
    </p>
    <p v-if="errorMsg || loadError" class="text-sm text-red-600">{{ errorMsg || t('common.somethingWrong') }}</p>
    <p v-if="infoMsg" class="text-sm text-emerald-700">{{ infoMsg }}</p>

    <section
      v-for="(week, w) in weeks"
      :key="week[0]"
      class="space-y-2 transition-opacity"
      :class="{ 'opacity-60': pending }"
    >
      <div class="flex items-baseline justify-between gap-3">
        <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-500">
          {{ t('mealPlan.week', { n: w + 1 }) }}
          <span class="font-normal normal-case tracking-normal text-slate-400">· {{ formatRange(week[0]!, week[6]!) }}</span>
        </h2>
        <p v-if="canEdit && w === 0" class="hidden text-xs text-slate-400 md:block">{{ t('mealPlan.dragHint') }}</p>
      </div>

      <div class="card overflow-hidden p-0">
        <div class="hidden border-b border-slate-100 bg-slate-50 md:grid md:grid-cols-[7.5rem_repeat(4,minmax(0,1fr))]">
          <div />
          <div
            v-for="m in MEALS"
            :key="m.key"
            class="border-l border-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            {{ m.icon }} {{ t(`mealPlan.meals.${m.key}`) }}
          </div>
        </div>

        <div
          v-for="day in week"
          :key="day"
          class="grid grid-cols-1 border-b border-slate-100 last:border-b-0 md:grid-cols-[7.5rem_repeat(4,minmax(0,1fr))]"
          :class="{ 'bg-emerald-50/60': day === today }"
        >
          <div
            class="flex items-center gap-2 px-4 pt-3 md:flex-col md:items-start md:justify-center md:gap-0.5 md:py-3"
            :class="day < today ? 'text-slate-400' : 'text-slate-900'"
          >
            <span class="text-sm font-semibold capitalize">{{ weekday(day) }}</span>
            <span class="text-sm">{{ dayMonth(day) }}</span>
            <span
              v-if="day === today"
              class="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white"
            >
              {{ t('mealPlan.today') }}
            </span>
          </div>

          <div
            v-for="m in MEALS"
            :key="m.key"
            class="px-2 py-1.5 transition md:min-h-[4.75rem] md:border-l md:border-slate-100 md:py-2"
            :class="{ 'bg-emerald-100/70 ring-2 ring-inset ring-emerald-400': dropTarget === slotKey(day, m.key) }"
            @dragover="onDragOver($event, day, m.key)"
            @dragleave="onDragLeave($event, day, m.key)"
            @drop="onDrop($event, day, m.key)"
          >
            <p class="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400 md:hidden">
              {{ m.icon }} {{ t(`mealPlan.meals.${m.key}`) }}
            </p>

            <ul class="space-y-1">
              <li
                v-for="entry in slot(day, m.key)"
                :key="entry.id"
                :draggable="canEdit"
                class="flex items-center gap-2 rounded-lg p-1.5 text-sm ring-1 ring-inset"
                :class="[
                  entry.recipe ? 'bg-white ring-slate-200' : 'bg-amber-50 ring-amber-200',
                  canEdit ? 'cursor-grab active:cursor-grabbing' : '',
                  dragging?.id === entry.id ? 'opacity-40' : '',
                ]"
                @dragstart="onDragStart($event, entry)"
                @dragend="onDragEnd"
              >
                <template v-if="entry.recipe">
                  <img
                    v-if="entry.recipe.imageUrl"
                    :src="entry.recipe.imageUrl"
                    alt=""
                    draggable="false"
                    class="h-8 w-8 shrink-0 rounded-md object-cover"
                  />
                  <span v-else class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100">🍽</span>
                  <NuxtLink
                    :to="`/recipes/${entry.recipe.id}`"
                    draggable="false"
                    class="line-clamp-2 min-w-0 flex-1 leading-tight text-slate-800 hover:text-emerald-700"
                    :title="entry.recipe.title"
                  >
                    {{ entry.recipe.title }}
                  </NuxtLink>
                </template>
                <template v-else>
                  <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-amber-100">📝</span>
                  <span class="line-clamp-2 min-w-0 flex-1 leading-tight text-amber-900" :title="entry.note ?? ''">
                    {{ entry.note }}
                  </span>
                </template>
                <button
                  v-if="canEdit"
                  type="button"
                  class="shrink-0 rounded p-1 text-xs text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  :aria-label="t('mealPlan.remove')"
                  :title="t('mealPlan.remove')"
                  @click="removeEntry(entry)"
                >
                  ✕
                </button>
              </li>
            </ul>

            <template v-if="canEdit">
              <button
                v-if="slot(day, m.key).length === 0"
                type="button"
                class="flex w-full items-center justify-center rounded-lg border border-dashed border-slate-200 py-2 text-xs font-medium text-slate-400 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 md:h-full md:min-h-[3.5rem]"
                @click="openPicker(day, m.key)"
              >
                + {{ t('mealPlan.addDish') }}
              </button>
              <button
                v-else
                type="button"
                class="mt-1 rounded px-1 text-xs font-medium text-slate-400 transition hover:text-emerald-700"
                @click="openPicker(day, m.key)"
              >
                + {{ t('mealPlan.addDish') }}
              </button>
            </template>
            <p v-else-if="slot(day, m.key).length === 0" class="px-1 py-1 text-sm text-slate-300">—</p>
          </div>
        </div>
      </div>
    </section>

    <MealPlanPicker
      :open="picker.open"
      :heading="t(`mealPlan.meals.${picker.meal}`)"
      :subheading="pickerSubheading"
      :recipes="recipes"
      :planned-counts="plannedCounts"
      :presets="pickerPresets"
      :note-placeholder="picker.meal === 'snack' ? t('mealPlan.snackNotePlaceholder') : undefined"
      @pick="addFromPicker({ recipeId: $event })"
      @note="addFromPicker({ note: $event })"
      @close="picker.open = false"
    />
  </div>
</template>
