<script setup lang="ts">
// Details of one planned dish: who eats it, whether it is cooked here or
// warmed-up leftovers of an earlier cooking, the batch it belongs to and
// which empty slots after the cooking could take the rest of the batch.

interface SlotOption {
  date: string
  meal: string
  label: string
  portions: number
}

interface BatchMeal {
  id: string
  label: string
  portions: number
  cooking: boolean
}

const props = defineProps<{
  open: boolean
  title: string
  subheading: string
  /** Short facts under the heading: cooking / warm-up time, estimated cost. */
  facts?: string[]
  imageUrl: string | null
  recipeId: string
  portions: number
  /** Cooked here (false = leftovers of `cookLabel`). */
  cooking: boolean
  /** Where it is cooked, for leftovers ("Sun · Dinner"). */
  cookLabel?: string
  /** Earlier cookings of the same dish this entry could be leftovers of. */
  cookOptions: Array<{ id: string; label: string }>
  /** Portions one batch makes (the recipe's servings); null when unknown. */
  servings: number | null
  /** Meals of the batch, cooking first (for a cooking entry). */
  batchMeals: BatchMeal[]
  /** Portions of the batch nobody is planned to eat yet; null when unknown. */
  portionsLeft: number | null
  /** Empty slots after the cooking that could take leftovers. */
  suggestions: SlotOption[]
  busy?: boolean
}>()

const emit = defineEmits<{
  portions: [count: number]
  cookHere: []
  leftoverOf: [cookId: string]
  addLeftovers: [slots: Array<{ date: string; meal: string }>]
  remove: [leftovers: 'keep' | 'delete']
  close: []
}>()

const { t } = useI18n()

const hasLeftovers = computed(() => props.cooking && props.batchMeals.length > 1)
const confirmingRemove = ref(false)
const pickedCook = ref('')
const checked = ref<Set<string>>(new Set())

const slotKey = (s: { date: string; meal: string }) => `${s.date}|${s.meal}`

// Pre-tick the earliest slots the leftover portions can feed.
function presetSuggestions() {
  const next = new Set<string>()
  let left = props.portionsLeft ?? 0
  for (const s of props.suggestions) {
    if (s.portions > left) continue
    next.add(slotKey(s))
    left -= s.portions
  }
  checked.value = next
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    confirmingRemove.value = false
    pickedCook.value = props.cookOptions[0]?.id ?? ''
    presetSuggestions()
  },
  { immediate: true },
)
// The batch changed (leftovers added, portions changed): re-tick.
watch(() => [props.portionsLeft, props.suggestions.length], presetSuggestions)

function toggle(s: SlotOption) {
  const next = new Set(checked.value)
  const key = slotKey(s)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  checked.value = next
}

const chosen = computed(() => props.suggestions.filter((s) => checked.value.has(slotKey(s))))
const chosenPortions = computed(() => chosen.value.reduce((sum, s) => sum + s.portions, 0))

function addChosen() {
  if (!chosen.value.length) return
  emit(
    'addLeftovers',
    chosen.value.map((s) => ({ date: s.date, meal: s.meal })),
  )
}

function remove() {
  if (hasLeftovers.value && !confirmingRemove.value) {
    confirmingRemove.value = true
    return
  }
  emit('remove', 'keep')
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
        :aria-label="title"
        class="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div class="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <img
            v-if="imageUrl"
            :src="imageUrl"
            alt=""
            class="h-12 w-12 shrink-0 rounded-lg object-cover"
          />
          <span
            v-else
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xl"
            >🍽</span
          >
          <div class="min-w-0 flex-1">
            <NuxtLink
              :to="`/recipes/${recipeId}`"
              class="block font-semibold leading-tight text-slate-900 hover:text-emerald-700"
            >
              {{ title }}
            </NuxtLink>
            <p class="text-sm text-slate-500">{{ subheading }}</p>
            <p v-if="facts?.length" class="mt-0.5 text-xs text-slate-500">
              {{ facts.join(' · ') }}
            </p>
          </div>
          <span v-if="busy" class="spinner mt-1 text-emerald-600" role="status">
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
          class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 transition-opacity"
          :class="{ 'pointer-events-none opacity-60': busy }"
        >
          <div class="space-y-2">
            <div class="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-medium">
              <button
                type="button"
                class="rounded-lg px-3 py-1.5 transition"
                :class="
                  cooking
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                "
                @click="!cooking && emit('cookHere')"
              >
                🔥 {{ t('mealPlan.cookHere') }}
              </button>
              <button
                type="button"
                class="rounded-lg px-3 py-1.5 transition disabled:cursor-not-allowed disabled:opacity-50"
                :class="
                  !cooking
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                "
                :disabled="cooking && cookOptions.length === 0"
                :title="
                  cooking && cookOptions.length === 0 ? t('mealPlan.noEarlierCooking') : undefined
                "
                @click="cooking && pickedCook && emit('leftoverOf', pickedCook)"
              >
                ♨️ {{ t('mealPlan.leftovers') }}
              </button>
            </div>
            <div v-if="cooking && cookOptions.length > 1" class="flex items-center gap-2 text-sm">
              <label class="shrink-0 text-slate-500" for="leftover-of">{{
                t('mealPlan.leftoversFromLabel')
              }}</label>
              <select id="leftover-of" v-model="pickedCook" class="input py-1">
                <option v-for="o in cookOptions" :key="o.id" :value="o.id">{{ o.label }}</option>
              </select>
            </div>
            <p class="text-xs text-slate-500">
              <template v-if="cooking">{{ t('mealPlan.cookHereHint') }}</template>
              <template v-else>{{ t('mealPlan.leftoversHint', { when: cookLabel }) }}</template>
            </p>
            <p v-if="cooking && cookOptions.length === 0" class="text-xs text-slate-400">
              {{ t('mealPlan.noEarlierCooking') }}
            </p>
          </div>

          <div class="flex items-center justify-between gap-3">
            <span class="text-sm font-medium text-slate-700">{{ t('mealPlan.whoEats') }}</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="btn-secondary h-8 w-8 p-0"
                :disabled="portions <= 1"
                :aria-label="t('mealPlan.fewerPeople')"
                @click="emit('portions', portions - 1)"
              >
                −
              </button>
              <span class="w-12 text-center text-sm font-semibold text-slate-900"
                >👤 {{ portions }}</span
              >
              <button
                type="button"
                class="btn-secondary h-8 w-8 p-0"
                :disabled="portions >= 50"
                :aria-label="t('mealPlan.morePeople')"
                @click="emit('portions', portions + 1)"
              >
                +
              </button>
            </div>
          </div>

          <div v-if="cooking" class="space-y-2">
            <div class="flex items-baseline justify-between gap-3">
              <p class="text-sm font-medium text-slate-700">{{ t('mealPlan.batchTitle') }}</p>
              <p v-if="servings" class="text-xs text-slate-500">
                {{ t('mealPlan.batchMakes', { count: servings }) }}
              </p>
            </div>
            <ul class="divide-y divide-slate-100 rounded-xl ring-1 ring-inset ring-slate-200">
              <li
                v-for="m in batchMeals"
                :key="m.id"
                class="flex items-center justify-between gap-2 px-3 py-1.5 text-sm"
              >
                <span :class="m.cooking ? 'text-slate-900' : 'text-slate-600'">
                  {{ m.cooking ? '🔥' : '♨️' }} {{ m.label }}
                </span>
                <span class="text-xs text-slate-500">👤 {{ m.portions }}</span>
              </li>
            </ul>
            <p v-if="portionsLeft === null" class="text-xs text-slate-500">
              {{ t('mealPlan.servingsUnknown') }}
              <NuxtLink
                :to="`/recipes/${recipeId}`"
                class="font-medium text-emerald-700 underline underline-offset-2"
              >
                {{ t('mealPlan.openRecipe') }}
              </NuxtLink>
            </p>
            <p v-else-if="portionsLeft > 0" class="text-xs font-medium text-emerald-700">
              {{ t('mealPlan.portionsLeft', { count: portionsLeft }) }}
            </p>
            <p v-else-if="portionsLeft < 0" class="text-xs font-medium text-amber-700">
              {{ t('mealPlan.portionsShort', { count: -portionsLeft }) }}
            </p>
            <p v-else class="text-xs text-slate-500">{{ t('mealPlan.portionsExact') }}</p>
          </div>

          <div v-if="cooking && suggestions.length" class="space-y-2">
            <p class="text-sm font-medium text-slate-700">{{ t('mealPlan.planLeftovers') }}</p>
            <ul class="space-y-1">
              <li v-for="s in suggestions" :key="slotKey(s)">
                <label
                  class="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    :checked="checked.has(slotKey(s))"
                    @change="toggle(s)"
                  />
                  <span class="flex-1 text-slate-700">{{ s.label }}</span>
                  <span class="text-xs text-slate-500">👤 {{ s.portions }}</span>
                </label>
              </li>
            </ul>
            <button
              type="button"
              class="btn-primary w-full"
              :disabled="!chosen.length || busy"
              @click="addChosen"
            >
              ♨️
              {{ t('mealPlan.addLeftovers', { count: chosen.length, portions: chosenPortions }) }}
            </button>
          </div>
        </div>

        <div class="border-t border-slate-100 px-5 py-3">
          <div v-if="confirmingRemove && hasLeftovers" class="space-y-2">
            <p class="text-sm text-slate-700">
              {{ t('mealPlan.removeWithLeftoversQuestion', { count: batchMeals.length - 1 }) }}
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="btn-secondary"
                :disabled="busy"
                @click="emit('remove', 'keep')"
              >
                {{ t('mealPlan.removeKeepLeftovers') }}
              </button>
              <button
                type="button"
                class="btn-danger"
                :disabled="busy"
                @click="emit('remove', 'delete')"
              >
                {{ t('mealPlan.removeWithLeftovers') }}
              </button>
              <button type="button" class="btn-secondary ml-auto" @click="confirmingRemove = false">
                {{ t('common.cancel') }}
              </button>
            </div>
          </div>
          <button v-else type="button" class="btn-danger" :disabled="busy" @click="remove">
            {{ t('mealPlan.remove') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
