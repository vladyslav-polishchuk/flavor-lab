<script setup lang="ts">
import { LEFTOVER_DAYS, compareSlots, defaultPortions } from '#shared/utils/mealPortions'
import { SNACK_KIND_ICONS, servingOf, type PantryIngredient, type SnackKind } from '~/utils/pantry'
import type { NameTranslations } from '#shared/utils/locales'

// Two-week meal plan: 14 days × breakfast / lunch / dinner / snack & treat.
// Each slot holds any number of dishes: saved recipes or single products (an
// ingredient + amount, e.g. 30 g of nuts). The snack slot
// holds the day's snack and allowed treat; its picker offers the pantry
// ingredients tagged as snacks / treats, one serving per click, so they are
// priced and land on the shopping list like recipe ingredients. The visible period
// always starts on a Monday and lives in `?start=YYYY-MM-DD`, so it can be
// bookmarked and the browser back button walks through periods.
//
// A dish is either cooked in its slot (🔥) or leftovers of a batch cooked
// earlier (♨️, e.g. Sunday's chili on Monday): only the cooking puts
// ingredients on the shopping list and counts the dish's cost; leftovers are
// free. Every dish is for a number of people (house defaults per meal and
// weekday/weekend), so the plan can tell how many portions of a batch are left.

type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'

interface MealPlanEntry {
  id: string
  date: string
  meal: Meal
  position: number
  recipe: {
    id: string
    title: string
    imageUrl: string | null
    cookingTimeMinutes: number | null
    /** How long it takes to warm up as leftovers. */
    reheatTimeMinutes: number | null
    servings: number | null
  } | null
  ingredient: { id: string; name: string; translations?: NameTranslations; icon: string | null; snackKind: SnackKind | null; inStock: boolean } | null
  quantity: number | null
  unit: string | null
  estimatedCost: number | null
  /** How many people eat the dish (recipe entries). */
  portions: number | null
  /** Leftovers: where the dish is cooked. Null when cooked here. */
  leftoverOf: { id: string; date: string; meal: Meal } | null
  /** Cooked here: meals and portions of the whole batch, leftovers included. */
  batch: { meals: number; portions: number } | null
}

const DAYS = 14
const MEALS: Array<{ key: Meal; icon: string }> = [
  { key: 'breakfast', icon: '🍳' },
  { key: 'lunch', icon: '🍲' },
  { key: 'dinner', icon: '🍝' },
  { key: 'snack', icon: '🍎' },
]

const { t, locale } = useI18n()
const { ingredientName, byIngredientName } = useIngredientName()
const { canEdit, mealPortions } = useHouse()
const { format, formatAmountCeil } = useCurrency()
const { unitLabel } = useUnits()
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
// Also load a few days around the period: dishes cooked just before it can be
// eaten as leftovers in it, and leftovers of its last days land just after it.
const fetchFrom = computed(() => addDaysIso(start.value, -LEFTOVER_DAYS))
const fetchTo = computed(() => addDaysIso(end.value, LEFTOVER_DAYS))

const {
  data: entries,
  pending,
  refresh,
  error: loadError,
} = await useFetch<MealPlanEntry[]>('/api/meal-plan', {
  query: { from: fetchFrom, to: fetchTo },
  default: () => [],
  // Deep so optimistic moves (changing an entry's date/meal) re-render.
  deep: true,
})
const { data: recipes } = await useFetch('/api/recipes', { default: () => [] })
const { data: ingredients } = await useFetch<PantryIngredient[]>('/api/ingredients', { default: () => [] })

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

// The entries of the visible two weeks (without the days loaded around them).
const periodEntries = computed(() => entries.value.filter((e) => e.date >= start.value && e.date <= end.value))

const plannedSlots = computed(() => new Set(periodEntries.value.map((e) => slotKey(e.date, e.meal))).size)
const totalSlots = DAYS * MEALS.length

// What the shopping list is built from: the rest of the visible period
// (today included). Null when the whole period is in the past.
const upcomingRange = computed(() => {
  const from = start.value > today ? start.value : today
  return from <= end.value ? { from, to: end.value } : null
})

// Dishes to cook and products still ahead of us, once per planned
// occurrence (leftovers need no shopping).
const upcomingCount = computed(
  () => periodEntries.value.filter((e) => (e.recipe || e.ingredient) && !e.leftoverOf && e.date >= today).length,
)

// How often each recipe is cooked in the visible two weeks (shown in the picker).
const plannedCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const e of periodEntries.value) {
    if (e.recipe && !e.leftoverOf) counts[e.recipe.id] = (counts[e.recipe.id] ?? 0) + 1
  }
  return counts
})

// --- Estimated cost -----------------------------------------------------------

// Average month length, to scale the two-week total to a monthly figure.
const DAYS_PER_MONTH = 365.25 / 12

// Flat estimate for one person's main meal when nothing in the slot can price
// it (empty, or recipes without ingredient prices), in PLN. An empty slot
// counts its usual number of people; an unpriced dish cooked there counts
// everyone its batch feeds. The Snack & Treat slot has no fallback: an
// unplanned snack costs nothing.
const FALLBACK_PORTION_COST = 30

// Each recipe's estimated cost (the whole batch, from ingredient prices), and
// the recipes some of whose ingredients have no price yet.
const recipeCosts = computed(() => new Map(recipes.value.map((r) => [r.id, r.estimatedCost ?? null])))
const partiallyPriced = computed(() => new Set(recipes.value.filter((r) => r.costIsPartial).map((r) => r.id)))

/** Estimated cost of one entry, or null when it can't be priced. */
function entryCost(e: MealPlanEntry): number | null {
  return e.recipe ? (recipeCosts.value.get(e.recipe.id) ?? null) : e.estimatedCost
}

/** A cooked dish's estimated cost for its card, e.g. "zł45" ("zł45+" when partly priced). */
function dishCostLabel(e: MealPlanEntry): string | null {
  if (!e.recipe || e.leftoverOf) return null
  const cost = entryCost(e)
  if (cost === null) return null
  return formatAmountCeil(cost) + (partiallyPriced.value.has(e.recipe.id) ? '+' : '')
}

function dishCostTitle(e: MealPlanEntry): string {
  const hint = t('mealPlan.batchCost')
  return e.recipe && partiallyPriced.value.has(e.recipe.id) ? `${hint}\n${t('mealPlan.costPartialHint')}` : hint
}

// Estimated cost of the visible two weeks, slot by slot: a slot with priced
// recipes / products costs the sum of their estimates (from pantry ingredient
// prices), a dish's full cost counting on the day it is cooked; a slot of
// leftovers only costs nothing; every other main-meal slot gets the fallback.
const costSummary = computed(() => {
  let pricedTotal = 0
  let pricedSlots = 0
  let leftoverSlots = 0
  let fallbackTotal = 0
  let fallbackSlots = 0
  for (const day of weeks.value.flat()) {
    for (const m of MEALS) {
      let slotCost = 0
      let priced = false
      let leftovers = false
      let unpricedPortions = 0
      for (const e of slot(day, m.key)) {
        if (e.leftoverOf) {
          leftovers = true
          continue
        }
        const cost = entryCost(e)
        if (cost === null) {
          unpricedPortions = Math.max(unpricedPortions, e.batch?.portions ?? 0)
          continue
        }
        slotCost += cost
        priced = true
      }
      if (priced) {
        pricedTotal += slotCost
        pricedSlots += 1
      } else if (leftovers) {
        leftoverSlots += 1
      } else if (m.key !== 'snack') {
        fallbackSlots += 1
        fallbackTotal += FALLBACK_PORTION_COST * (unpricedPortions || defaultPortions(mealPortions.value, day, m.key))
      }
    }
  }
  const total = pricedTotal + fallbackTotal
  return {
    total,
    monthly: (total / DAYS) * DAYS_PER_MONTH,
    pricedTotal,
    pricedSlots,
    leftoverSlots,
    fallbackTotal,
    fallbackSlots,
  }
})

const costTitle = computed(() =>
  [
    t('mealPlan.costRecipes', {
      count: costSummary.value.pricedSlots,
      amount: formatAmountCeil(costSummary.value.pricedTotal),
    }),
    t('mealPlan.costLeftovers', { count: costSummary.value.leftoverSlots }),
    t('mealPlan.costFallback', {
      count: costSummary.value.fallbackSlots,
      amount: formatAmountCeil(costSummary.value.fallbackTotal),
      perPerson: formatAmountCeil(FALLBACK_PORTION_COST),
    }),
    t('mealPlan.costHint'),
  ].join('\n'),
)

// --- Product entries (snacks & treats) --------------------------------------

/** "30 g", "2 pcs" — a number plus its translated unit. */
function formatQuantity(quantity: number, unit: string | null) {
  const n = new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }).format(quantity)
  return unit ? `${n} ${unitLabel(unit)}` : n
}

function entryIcon(e: MealPlanEntry) {
  const ing = e.ingredient!
  return ing.icon || (ing.snackKind ? SNACK_KIND_ICONS[ing.snackKind] : '🛒')
}

function entryTitle(e: MealPlanEntry) {
  const ing = e.ingredient!
  return [
    ingredientName(ing),
    e.quantity !== null ? formatQuantity(e.quantity, e.unit) : '',
    ing.inStock ? t('mealPlan.productInStock') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** The payload that re-creates an entry's dish elsewhere (Alt-drag copy). */
function sameDish(e: MealPlanEntry): NewDish {
  // A copied leftover is one more meal of the same batch.
  if (e.leftoverOf) return { leftoverOf: e.leftoverOf.id }
  if (e.recipe) return { recipeId: e.recipe.id }
  return { ingredientId: e.ingredient!.id, quantity: e.quantity, unit: e.unit }
}

// --- Adding / removing ------------------------------------------------------

const picker = reactive({ open: false, date: today, meal: 'breakfast' as Meal })

function openPicker(date: string, meal: Meal) {
  errorMsg.value = ''
  leftoverPrompt.value = null
  picker.date = date
  picker.meal = meal
  picker.open = true
}

type NewDish = {
  recipeId?: string
  ingredientId?: string
  leftoverOf?: string
  quantity?: number | null
  unit?: string | null
}

async function createEntry(date: string, meal: Meal, dish: NewDish) {
  const created = await $fetch<MealPlanEntry>('/api/meal-plan', {
    method: 'POST',
    body: { date, meal, ...dish },
  })
  // Leftovers change their batch (and may take over its cooking): reload.
  if (dish.leftoverOf) await refresh()
  else entries.value = [...entries.value, created]
  return created
}

async function addFromPicker(dish: NewDish) {
  try {
    const created = await createEntry(picker.date, picker.meal, dish)
    picker.open = false
    if (!dish.leftoverOf) offerLeftovers(created)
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

// --- Cooking & leftovers ------------------------------------------------------

/** Capitalize the first letter only ("пн 8 бер." → "Пн 8 бер."). */
const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase(locale.value) + text.slice(1)

/** "Mon 15 Dec · Dinner" */
const slotLabel = (date: string, meal: Meal) =>
  upperFirst(`${weekday(date)} ${dayMonth(date)} · ${t(`mealPlan.meals.${meal}`)}`)

/** Where a leftover comes from, short: the weekday, or the meal on the same day. */
function cookedWhen(entry: MealPlanEntry) {
  const src = entry.leftoverOf!
  return src.date === entry.date ? t(`mealPlan.meals.${src.meal}`).toLowerCase() : weekday(src.date)
}

/** Portions of a batch cooked here that nobody is planned to eat yet; null when unknown. */
function portionsLeft(e: MealPlanEntry): number | null {
  if (!e.recipe?.servings || !e.batch) return null
  return e.recipe.servings - e.batch.portions
}

// Meals of one batch get the same colour dot, so Sunday's chili can be traced
// to Monday's and Tuesday's leftovers.
const BATCH_COLORS = ['bg-orange-400', 'bg-sky-400', 'bg-violet-400', 'bg-teal-400', 'bg-rose-400', 'bg-amber-400']
function batchColor(e: MealPlanEntry): string | null {
  const cookId = e.leftoverOf?.id ?? (e.batch && e.batch.meals > 1 ? e.id : null)
  if (!cookId) return null
  let hash = 0
  for (const ch of cookId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return BATCH_COLORS[hash % BATCH_COLORS.length]!
}

const daysBetween = (from: string, to: string) =>
  Math.round((parseIsoDate(to)!.getTime() - parseIsoDate(from)!.getTime()) / 86_400_000)

/** The loaded meals of the batch cooked in `cook`, cooking first. */
function batchMeals(cook: MealPlanEntry) {
  return entries.value
    .filter((e) => e.id === cook.id || e.leftoverOf?.id === cook.id)
    .sort(compareSlots)
}

/** Empty lunch and dinner slots in the days after a cooking (from today on). */
function leftoverSlots(cook: MealPlanEntry) {
  const out: Array<{ date: string; meal: Meal; label: string; portions: number }> = []
  for (let i = 0; i <= LEFTOVER_DAYS; i++) {
    const date = addDaysIso(cook.date, i)
    if (date < today) continue
    for (const meal of ['lunch', 'dinner'] as const) {
      if (compareSlots({ date, meal }, cook) <= 0 || slot(date, meal).length) continue
      out.push({ date, meal, label: slotLabel(date, meal), portions: defaultPortions(mealPortions.value, date, meal) })
    }
  }
  return out
}

/** Earlier cookings of the same dish an entry could be leftovers of, latest first. */
function cookOptions(entry: MealPlanEntry) {
  return entries.value
    .filter(
      (e) =>
        e.id !== entry.id &&
        e.recipe?.id === entry.recipe?.id &&
        !e.leftoverOf &&
        compareSlots(e, entry) < 0 &&
        daysBetween(e.date, entry.date) <= LEFTOVER_DAYS,
    )
    .sort((a, b) => compareSlots(b, a))
    .map((e) => ({ id: e.id, label: slotLabel(e.date, e.meal) }))
}

// After planning a dish that makes more than this meal needs: offer to plan
// the rest as leftovers.
const leftoverPrompt = ref<{ entryId: string; title: string; servings: number; left: number } | null>(null)

function offerLeftovers(created: MealPlanEntry) {
  const left = portionsLeft(created)
  if (!created.recipe || left === null || left <= 0 || !leftoverSlots(created).length) return
  leftoverPrompt.value = { entryId: created.id, title: created.recipe.title, servings: created.recipe.servings!, left }
}

function openPromptedEntry() {
  const entry = entries.value.find((e) => e.id === leftoverPrompt.value?.entryId)
  leftoverPrompt.value = null
  if (entry) openEntry(entry)
}

// The dish dialog: who eats, cooked here vs leftovers, the batch.
const dialog = reactive({ open: false, entryId: '' })
const dialogBusy = ref(false)
const dialogEntry = computed(() => (dialog.open ? (entries.value.find((e) => e.id === dialog.entryId) ?? null) : null))
watch(dialogEntry, (e) => {
  if (dialog.open && !e && !pending.value) dialog.open = false
})

function openEntry(entry: MealPlanEntry) {
  if (!entry.recipe) return
  // Nothing to change without edit rights: the card leads to the recipe instead.
  if (!canEdit.value) return navigateTo(`/recipes/${entry.recipe.id}`)
  errorMsg.value = ''
  leftoverPrompt.value = null
  dialog.entryId = entry.id
  dialog.open = true
}

/** Times and cost shown under the dish dialog's heading. */
function dishFacts(e: MealPlanEntry): string[] {
  const facts: string[] = []
  if (e.leftoverOf) {
    if (e.recipe?.reheatTimeMinutes) facts.push(`♨️ ${t('mealPlan.warmUpFact', { count: e.recipe.reheatTimeMinutes })}`)
    return facts
  }
  if (e.recipe?.cookingTimeMinutes) facts.push(`🔥 ${t('mealPlan.cookFact', { count: e.recipe.cookingTimeMinutes })}`)
  const cost = dishCostLabel(e)
  if (cost) facts.push(`💰 ${t('mealPlan.dishCost', { amount: cost })}`)
  return facts
}

const dialogProps = computed(() => {
  const e = dialogEntry.value
  if (!e?.recipe) return null
  const cooking = !e.leftoverOf
  return {
    title: e.recipe.title,
    subheading: upperFirst(`${longFmt.value.format(parseIsoDate(e.date)!)} · ${t(`mealPlan.meals.${e.meal}`)}`),
    facts: dishFacts(e),
    imageUrl: e.recipe.imageUrl,
    recipeId: e.recipe.id,
    portions: e.portions ?? 1,
    cooking,
    cookLabel: e.leftoverOf ? slotLabel(e.leftoverOf.date, e.leftoverOf.meal) : undefined,
    cookOptions: cooking ? cookOptions(e) : [],
    servings: e.recipe.servings,
    batchMeals: cooking
      ? batchMeals(e).map((m) => ({
          id: m.id,
          label: slotLabel(m.date, m.meal),
          portions: m.portions ?? 1,
          cooking: !m.leftoverOf,
        }))
      : [],
    portionsLeft: cooking ? portionsLeft(e) : null,
    suggestions: cooking ? leftoverSlots(e) : [],
  }
})

/** Run a dish-dialog change, then reload (batches may have changed). */
async function dialogAction(action: () => Promise<unknown>, close = false) {
  dialogBusy.value = true
  errorMsg.value = ''
  try {
    await action()
    if (close) dialog.open = false
  } catch (err) {
    fail(err)
  } finally {
    await refresh()
    dialogBusy.value = false
  }
}

const patchEntry = (id: string, body: Record<string, unknown>) =>
  $fetch(`/api/meal-plan/${id}`, { method: 'PATCH', body })

const setPortions = (n: number) => dialogAction(() => patchEntry(dialog.entryId, { portions: n }))
const cookHere = () => dialogAction(() => patchEntry(dialog.entryId, { leftoverOf: null }))
const makeLeftoverOf = (cookId: string) => dialogAction(() => patchEntry(dialog.entryId, { leftoverOf: cookId }))
const addLeftovers = (slots: Array<{ date: string; meal: string }>) =>
  dialogAction(async () => {
    for (const s of slots) {
      await $fetch('/api/meal-plan', { method: 'POST', body: { ...s, leftoverOf: dialog.entryId } })
    }
  })
const removeFromDialog = (leftovers: 'keep' | 'delete') =>
  dialogAction(() => $fetch(`/api/meal-plan/${dialog.entryId}`, { method: 'DELETE', query: { leftovers } }), true)

// The picker's "In the fridge": dishes cooked in the days before the slot
// with portions left (or unknown servings).
const pickerFridge = computed(() => {
  if (!picker.open || picker.meal === 'snack') return undefined
  const target = { date: picker.date, meal: picker.meal }
  return entries.value
    .filter(
      (e) =>
        e.recipe &&
        !e.leftoverOf &&
        compareSlots(e, target) < 0 &&
        !(e.date === target.date && e.meal === target.meal) &&
        daysBetween(e.date, target.date) <= LEFTOVER_DAYS,
    )
    .sort((a, b) => compareSlots(b, a))
    .map((e) => ({
      id: e.id,
      title: e.recipe!.title,
      imageUrl: e.recipe!.imageUrl,
      label: slotLabel(e.date, e.meal),
      left: portionsLeft(e),
      reheatTimeMinutes: e.recipe!.reheatTimeMinutes,
    }))
    .filter((f) => f.left === null || f.left > 0)
})

// --- Drag & drop (native HTML5): drop moves, Alt/Ctrl/⌘ + drop copies --------

const dragging = ref<MealPlanEntry | null>(null)
const dropTarget = ref<string | null>(null)

const wantsCopy = (e: DragEvent) => e.altKey || e.ctrlKey || e.metaKey

function onDragStart(event: DragEvent, entry: MealPlanEntry) {
  dragging.value = entry
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copyMove'
    // Firefox only starts a drag when some data is set.
    event.dataTransfer.setData('text/plain', entry.recipe?.title ?? ingredientName(entry.ingredient))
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
      await createEntry(day, meal, sameDish(entry))
      return
    }
    if (entry.date === day && entry.meal === meal) return

    // Optimistic: show it in the new slot (last) right away.
    const last = slot(day, meal).at(-1)
    entry.date = day
    entry.meal = meal
    entry.position = (last?.position ?? -1) + 1
    await $fetch(`/api/meal-plan/${entry.id}`, { method: 'PATCH', body: { date: day, meal } })
    // Portions follow the new slot, and the batch's cooking may change hands.
    if (entry.recipe) await refresh()
  } catch (err) {
    fail(err)
    await refresh()
  }
}

// --- Period actions -----------------------------------------------------------

async function buildShoppingList() {
  const range = upcomingRange.value
  if (!range || upcomingCount.value === 0) return
  if (!confirm(t('mealPlan.confirmShopping', { count: upcomingCount.value }))) return
  busy.value = true
  errorMsg.value = ''
  try {
    await $fetch('/api/shopping-list/generate', { method: 'POST', body: { mealPlan: range } })
    await navigateTo('/shopping-list')
  } catch (err) {
    fail(err)
  } finally {
    busy.value = false
  }
}

async function copyPrevious() {
  if (periodEntries.value.length > 0 && !confirm(t('mealPlan.confirmCopy'))) return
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
    // Leftovers after the period of dishes cooked in it are now cooked there.
    await refresh()
  } catch (err) {
    fail(err)
    await refresh()
  } finally {
    busy.value = false
  }
}

const pickerSubheading = computed(() => longFmt.value.format(parseIsoDate(picker.date)!))

// The Snack & Treat picker's chips: pantry ingredients tagged as snacks /
// treats, each with its serving size and what one serving costs.
const pickerProducts = computed(() => {
  if (picker.meal !== 'snack') return undefined
  const group = (kind: SnackKind) =>
    ingredients.value
      .filter((i) => i.snackKind === kind)
      .sort(byIngredientName)
      .map((i) => {
        const serving = servingOf(i)
        const hint = [
          serving.quantity !== null ? formatQuantity(serving.quantity, serving.unit) : '',
          i.servingCost !== null ? `≈ ${format(i.servingCost)}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
        return {
          id: i.id,
          name: ingredientName(i),
          icon: i.icon || SNACK_KIND_ICONS[kind],
          hint,
          inStock: i.stockQuantity > 0,
          tone: kind,
        }
      })
  return [
    { title: t('mealPlan.snackPresets'), items: group('snack') },
    { title: t('mealPlan.treatPresets'), items: group('treat') },
  ]
})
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
          :disabled="busy || !upcomingRange || upcomingCount === 0"
          :title="!upcomingRange || upcomingCount === 0 ? t('mealPlan.noUpcoming') : ''"
          @click="buildShoppingList"
        >
          🛒 {{ t('mealPlan.buildShoppingList') }}
        </button>
        <button type="button" class="btn-secondary" :disabled="busy" @click="copyPrevious">
          {{ t('mealPlan.copyPrevious') }}
        </button>
        <button type="button" class="btn-danger" :disabled="busy || periodEntries.length === 0" @click="clearPeriod">
          {{ t('mealPlan.clear') }}
        </button>
      </div>
    </div>

    <p v-if="!canEdit" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
      {{ t('house.viewerReadonly') }}
    </p>
    <p v-if="errorMsg || loadError" class="text-sm text-red-600">{{ errorMsg || t('common.somethingWrong') }}</p>
    <p v-if="infoMsg" class="text-sm text-emerald-700">{{ infoMsg }}</p>

    <div
      v-if="leftoverPrompt && canEdit"
      class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-orange-50 px-4 py-3 text-sm text-orange-900 ring-1 ring-inset ring-orange-200"
    >
      <span class="flex-1">
        ♨️
        {{ t('mealPlan.leftoverPrompt', { title: leftoverPrompt.title, servings: leftoverPrompt.servings, left: leftoverPrompt.left }) }}
      </span>
      <button
        type="button"
        class="btn-primary"
        @click="openPromptedEntry"
      >
        {{ t('mealPlan.planLeftovers') }}
      </button>
      <button
        type="button"
        class="rounded p-1 text-orange-700/70 hover:bg-orange-100"
        :aria-label="t('common.cancel')"
        @click="leftoverPrompt = null"
      >
        ✕
      </button>
    </div>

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
                class="group flex items-center gap-2 rounded-lg p-1.5 text-sm"
                :class="[
                  entry.leftoverOf
                    ? 'border border-dashed border-orange-300 bg-orange-50/50'
                    : 'bg-white ring-1 ring-inset ring-slate-200',
                  canEdit ? 'cursor-grab active:cursor-grabbing' : entry.recipe ? 'cursor-pointer' : '',
                  entry.recipe ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500' : '',
                  dragging?.id === entry.id ? 'opacity-40' : '',
                ]"
                @dragstart="onDragStart($event, entry)"
                @dragend="onDragEnd"
                :tabindex="entry.recipe ? 0 : undefined"
                :role="entry.recipe ? 'button' : undefined"
                @click="openEntry(entry)"
                @keydown.enter.self="openEntry(entry)"
                @keydown.space.self.prevent="openEntry(entry)"
              >
                <template v-if="entry.recipe">
                  <img
                    v-if="entry.recipe.imageUrl"
                    :src="entry.recipe.imageUrl"
                    alt=""
                    draggable="false"
                    class="h-10 w-10 shrink-0 rounded-md object-cover"
                    :class="{ 'opacity-60 saturate-50': entry.leftoverOf }"
                  />
                  <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-slate-100">🍽</span>
                  <span class="min-w-0 flex-1 leading-tight">
                    <span
                      class="line-clamp-3 transition group-hover:text-emerald-700"
                      :class="entry.leftoverOf ? 'text-slate-600' : 'text-slate-800'"
                      :title="entry.recipe.title"
                    >
                      {{ entry.recipe.title }}
                    </span>
                    <span class="mt-0.5 flex flex-wrap items-center gap-x-1 text-xs text-slate-400">
                      <span
                        v-if="batchColor(entry)"
                        class="h-2 w-2 shrink-0 rounded-full"
                        :class="batchColor(entry)!"
                        aria-hidden="true"
                      />
                      <span v-if="entry.leftoverOf" class="text-orange-700/80" :title="t('mealPlan.leftovers')">
                        ♨️ {{ t('mealPlan.fromWhen', { when: cookedWhen(entry) }) }}
                      </span>
                      <span v-else :title="t('mealPlan.cookHere')">
                        🔥{{
                          entry.recipe.cookingTimeMinutes
                            ? ` ${t('recipes.cookingTime', { count: entry.recipe.cookingTimeMinutes })}`
                            : ''
                        }}
                      </span>
                      <span
                        v-if="entry.leftoverOf && entry.recipe.reheatTimeMinutes"
                        class="text-orange-700/80"
                        :title="t('mealPlan.warmUpTime')"
                      >
                        · ⏲ {{ t('recipes.cookingTime', { count: entry.recipe.reheatTimeMinutes }) }}
                      </span>
                      <span :title="t('mealPlan.whoEats')">· 👤{{ entry.portions }}</span>
                      <span v-if="dishCostLabel(entry)" :title="dishCostTitle(entry)">· 💰{{ dishCostLabel(entry) }}</span>
                      <template v-if="!entry.leftoverOf && portionsLeft(entry) !== null && portionsLeft(entry) !== 0">
                        <span v-if="portionsLeft(entry)! > 0" class="text-emerald-600">
                          · {{ t('mealPlan.leftShort', { count: portionsLeft(entry) }) }}
                        </span>
                        <span v-else class="text-amber-600">
                          · {{ t('mealPlan.shortShort', { count: -portionsLeft(entry)! }) }}
                        </span>
                      </template>
                    </span>
                  </span>
                </template>
                <template v-else-if="entry.ingredient">
                  <span
                    class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-base"
                    :class="entry.ingredient.snackKind === 'treat' ? 'bg-rose-100' : 'bg-lime-100'"
                    aria-hidden="true"
                  >
                    {{ entryIcon(entry) }}
                  </span>
                  <span class="min-w-0 flex-1 leading-tight" :title="entryTitle(entry)">
                    <span class="line-clamp-3 text-slate-800">{{ ingredientName(entry.ingredient) }}</span>
                    <span v-if="entry.quantity !== null" class="block text-xs text-slate-400">
                      {{ formatQuantity(entry.quantity, entry.unit) }}
                      <template v-if="entry.estimatedCost !== null">· {{ format(entry.estimatedCost) }}</template>
                    </span>
                  </span>
                </template>
                <!-- Dishes open a dialog with its own remove button; only direct items need one here. -->
                <button
                  v-if="canEdit && !entry.recipe"
                  type="button"
                  class="shrink-0 rounded p-1 text-xs text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  :aria-label="t('mealPlan.remove')"
                  :title="t('mealPlan.remove')"
                  @click.stop="removeEntry(entry)"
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
      :products="pickerProducts"
      :products-empty-hint="t('mealPlan.noSnackProducts')"
      :fridge="pickerFridge"
      @pick="addFromPicker({ recipeId: $event })"
      @product="addFromPicker({ ingredientId: $event })"
      @leftover="addFromPicker({ leftoverOf: $event })"
      @close="picker.open = false"
    />

    <MealPlanEntryDialog
      v-if="dialogProps"
      :open="dialog.open"
      v-bind="dialogProps"
      :busy="dialogBusy"
      @portions="setPortions"
      @cook-here="cookHere"
      @leftover-of="makeLeftoverOf"
      @add-leftovers="addLeftovers"
      @remove="removeFromDialog"
      @close="dialog.open = false"
    />
  </div>
</template>
