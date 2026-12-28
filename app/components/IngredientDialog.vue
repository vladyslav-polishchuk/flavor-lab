<script setup lang="ts">
import {
  CATEGORY_ICONS,
  INGREDIENT_CATEGORIES,
  MAX_SHELF_LIFE_DAYS,
  SHELF_LIFE_PERIODS,
  SNACK_KIND_ICONS,
  splitShelfLife,
  type IngredientCategory,
  type PantryIngredient,
  type ShelfLifePeriod,
  type SnackKind,
} from '~/utils/pantry'
import { LOCALES, LOCALE_CODES, type LocaleCode } from '#shared/utils/locales'

// Create a new ingredient, or edit an existing one's store category (which
// groups it on the shopping list), stock, price, pack size
// (how it's sold, so the shopping list buys whole packs), shelf life
// and Snack & Treat facets (whether the meal plan offers it as a snack or a
// treat, one serving's size and its emoji), and its name in each language.
// `ingredient` null = create mode. In create mode a name that an existing
// ingredient already goes by (in any language) is flagged up front, offering
// to edit that one instead of making a duplicate.
const props = defineProps<{
  open: boolean
  ingredient: PantryIngredient | null
  existing: PantryIngredient[]
}>()

const emit = defineEmits<{
  close: []
  saved: [ingredient: PantryIngredient]
  editExisting: [id: string]
}>()

const { t } = useI18n()
const { ingredientName, findByName } = useIngredientName()
const { currency } = useCurrency()
const { formatShelfLife, periodOptions } = useShelfLife()
const { unitLabel } = useUnits()

const isEdit = computed(() => props.ingredient !== null)

const emptyTranslations = () =>
  Object.fromEntries(LOCALE_CODES.map((code) => [code, ''])) as Record<LocaleCode, string>

const form = reactive({
  name: '',
  // Empty = not set: shows the original name.
  translations: emptyTranslations(),
  category: null as IngredientCategory | null,
  stockQuantity: 0 as number | null,
  stockUnit: '',
  price: null as number | null,
  priceQuantity: 1 as number | null,
  priceUnit: '',
  packQuantity: null as number | null,
  packUnit: '',
  shelfValue: null as number | null,
  shelfPeriod: 'days' as ShelfLifePeriod,
  snackKind: null as SnackKind | null,
  servingQuantity: null as number | null,
  servingUnit: '',
  icon: '',
})

const CATEGORY_OPTIONS: Array<IngredientCategory | null> = [...INGREDIENT_CATEGORIES, null]
const SNACK_KIND_OPTIONS: Array<SnackKind | null> = [null, 'snack', 'treat']
const saving = ref(false)
const errorMsg = ref('')
const nameInput = ref<HTMLInputElement | null>(null)

// Quick picks for the most common shelf lives (in days).
const SHELF_PRESETS = [3, 7, 14, 30, 90, 365]

function reset() {
  const ing = props.ingredient
  const shelf = ing?.shelfLifeDays ? splitShelfLife(ing.shelfLifeDays) : null
  Object.assign(form, {
    name: ing?.name ?? '',
    translations: { ...emptyTranslations(), ...ing?.translations },
    category: ing?.category ?? null,
    stockQuantity: ing?.stockQuantity ?? 0,
    stockUnit: ing?.stockUnit ?? '',
    price: ing?.price ?? null,
    priceQuantity: ing?.priceQuantity ?? 1,
    priceUnit: ing?.priceUnit ?? '',
    packQuantity: ing?.packQuantity ?? null,
    packUnit: ing?.packUnit ?? '',
    shelfValue: shelf?.value ?? null,
    shelfPeriod: shelf?.period ?? 'days',
    snackKind: ing?.snackKind ?? null,
    servingQuantity: ing?.servingQuantity ?? null,
    servingUnit: ing?.servingUnit ?? '',
    icon: ing?.icon ?? '',
  })
  errorMsg.value = ''
}

watch(
  () => [props.open, props.ingredient?.id],
  async ([open]) => {
    if (!open) return
    reset()
    await nextTick()
    if (!isEdit.value) nameInput.value?.focus()
  },
  { immediate: true },
)

// Existing ingredient going by the same name in any language (create mode only).
const duplicate = computed(() =>
  isEdit.value ? null : (findByName(props.existing, form.name) ?? null),
)

// Shelf life in days, or null when left empty. NaN = invalid input.
const shelfLifeDays = computed<number | null>(() => {
  const v = form.shelfValue
  if (v === null || v === undefined || (v as unknown) === '') return null
  if (!Number.isFinite(v) || v <= 0) return Number.NaN
  return Math.max(1, Math.round(v * SHELF_LIFE_PERIODS[form.shelfPeriod]))
})

const shelfError = computed(() => {
  const days = shelfLifeDays.value
  if (days === null) return ''
  if (Number.isNaN(days)) return t('pantry.shelfInvalid')
  if (days > MAX_SHELF_LIFE_DAYS) return t('pantry.shelfTooLong')
  return ''
})

function pickPreset(days: number) {
  const { value, period } = splitShelfLife(days)
  form.shelfValue = value
  form.shelfPeriod = period
}

function clearShelfLife() {
  form.shelfValue = null
}

// Most prices are entered for the pack you buy, so offer it as the pack size.
const priceAmount = computed(() => {
  const q = num(form.priceQuantity)
  return form.price !== null && q !== null && q > 0 ? { quantity: q, unit: form.priceUnit } : null
})
const canCopyPriceAmount = computed(
  () =>
    priceAmount.value !== null &&
    (num(form.packQuantity) !== priceAmount.value.quantity ||
      form.packUnit !== priceAmount.value.unit),
)

function usePriceAmount() {
  if (!priceAmount.value) return
  form.packQuantity = priceAmount.value.quantity
  form.packUnit = priceAmount.value.unit
}

const canSubmit = computed(
  () =>
    !saving.value &&
    !shelfError.value &&
    (isEdit.value || (form.name.trim() !== '' && !duplicate.value)),
)

/** Empty / NaN number inputs become null. */
function num(value: number | null): number | null {
  return value === null || value === undefined || (value as unknown) === '' || Number.isNaN(value)
    ? null
    : Number(value)
}

async function submit() {
  if (!canSubmit.value) return
  errorMsg.value = ''
  saving.value = true
  const body = {
    // Every language is sent: an emptied one is cleared.
    translations: Object.fromEntries(
      LOCALE_CODES.map((code) => [code, form.translations[code].trim() || null]),
    ),
    stockQuantity: Math.max(0, num(form.stockQuantity) ?? 0),
    stockUnit: form.stockUnit || null,
    price: num(form.price),
    priceQuantity: (num(form.priceQuantity) ?? 0) > 0 ? num(form.priceQuantity) : 1,
    priceUnit: form.priceUnit || null,
    // Empty = sold loose; a pack without a unit is a count of pieces.
    packQuantity: (num(form.packQuantity) ?? 0) > 0 ? num(form.packQuantity) : null,
    packUnit: (num(form.packQuantity) ?? 0) > 0 ? form.packUnit || 'pieces' : null,
    shelfLifeDays: shelfLifeDays.value,
    category: form.category,
    snackKind: form.snackKind,
    servingQuantity: (num(form.servingQuantity) ?? 0) > 0 ? num(form.servingQuantity) : null,
    servingUnit: form.servingUnit || null,
    icon: form.icon.trim() || null,
  }
  try {
    const saved = isEdit.value
      ? await $fetch<PantryIngredient>(`/api/ingredients/${props.ingredient!.id}`, {
          method: 'PATCH',
          body,
        })
      : await $fetch<PantryIngredient>('/api/ingredients', {
          method: 'POST',
          body: { name: form.name.trim(), ...body },
        })
    emit('saved', saved)
  } catch (err: any) {
    errorMsg.value =
      err?.data?.statusMessage ||
      err?.statusMessage ||
      err?.message ||
      (isEdit.value ? t('common.somethingWrong') : t('pantry.couldNotAdd'))
  } finally {
    saving.value = false
  }
}

function onKeydown(event: KeyboardEvent) {
  if (props.open && event.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

const heading = computed(() =>
  isEdit.value ? ingredientName(props.ingredient) : t('pantry.newIngredient'),
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      @click.self="emit('close')"
    >
      <form
        role="dialog"
        aria-modal="true"
        :aria-label="heading"
        class="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
        @submit.prevent="submit"
      >
        <div class="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div class="min-w-0">
            <h2 class="break-words font-semibold text-slate-900">{{ heading }}</h2>
            <p class="text-sm text-slate-500">
              {{ isEdit ? t('pantry.dialogEditSubtitle') : t('pantry.dialogNewSubtitle') }}
            </p>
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

        <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <!-- Name (create only: renaming isn't supported) -->
          <div v-if="!isEdit">
            <label class="label" for="ing-name">{{ t('common.name') }}</label>
            <input
              id="ing-name"
              ref="nameInput"
              v-model="form.name"
              class="input"
              maxlength="200"
              autocomplete="off"
              :placeholder="t('pantry.itemPlaceholder')"
            />
            <p
              v-if="duplicate"
              class="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-amber-700"
            >
              {{ t('pantry.alreadyExists', { name: ingredientName(duplicate) }) }}
              <button
                type="button"
                class="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
                @click="emit('editExisting', duplicate.id)"
              >
                {{ t('pantry.editExisting') }}
              </button>
            </p>
          </div>

          <!-- Name in each language: everyone sees the one for the language they use -->
          <fieldset>
            <legend class="label">{{ t('pantry.sectionNames') }}</legend>
            <p v-if="isEdit" class="mb-2 text-xs text-slate-500">
              {{ t('pantry.originalName', { name: ingredient!.name }) }}
            </p>
            <div class="grid grid-cols-2 gap-2">
              <div v-for="l in LOCALES" :key="l.code">
                <label class="label text-xs" :for="`ing-name-${l.code}`">{{ l.name }}</label>
                <input
                  :id="`ing-name-${l.code}`"
                  v-model="form.translations[l.code]"
                  class="input"
                  maxlength="200"
                  autocomplete="off"
                  :placeholder="isEdit ? ingredient!.name : form.name"
                />
              </div>
            </div>
            <p class="mt-1.5 text-xs text-slate-500">{{ t('pantry.namesHint') }}</p>
          </fieldset>

          <!-- Store category: groups the shopping list by where things sit in the shop -->
          <fieldset>
            <legend class="label">{{ t('pantry.sectionCategory') }}</legend>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="cat in CATEGORY_OPTIONS"
                :key="cat ?? 'other'"
                type="button"
                class="rounded-full px-3 py-1 text-sm ring-1 ring-inset transition"
                :class="
                  form.category === cat
                    ? 'bg-emerald-600 text-white ring-emerald-600'
                    : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-100'
                "
                :aria-pressed="form.category === cat"
                @click="form.category = cat"
              >
                {{ CATEGORY_ICONS[cat ?? 'other'] }} {{ t(`categories.${cat ?? 'other'}`) }}
              </button>
            </div>
            <p class="mt-1.5 text-xs text-slate-500">{{ t('pantry.categoryHint') }}</p>
          </fieldset>

          <!-- Stock -->
          <fieldset>
            <legend class="label">{{ t('pantry.sectionStock') }}</legend>
            <div class="grid grid-cols-2 gap-2">
              <input
                v-model.number="form.stockQuantity"
                type="number"
                inputmode="decimal"
                step="any"
                min="0"
                class="input"
                :aria-label="t('common.qty')"
              />
              <UnitInput
                v-model="form.stockUnit"
                input-id="ing-stock-unit"
                :aria-label="t('common.unit')"
              />
            </div>
          </fieldset>

          <!-- Typical price -->
          <fieldset>
            <legend class="label">{{ t('pantry.sectionPrice') }}</legend>
            <div class="grid grid-cols-[1fr_auto_4.5rem_1fr] items-center gap-2">
              <div class="relative">
                <span
                  class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2 text-xs font-medium text-slate-400"
                >
                  {{ currency }}
                </span>
                <input
                  v-model.number="form.price"
                  type="number"
                  inputmode="decimal"
                  step="any"
                  min="0"
                  class="input pl-11"
                  :placeholder="t('prices.pricePlaceholder')"
                  :aria-label="t('prices.priceLabel', { currency })"
                />
              </div>
              <span class="text-sm text-slate-400">{{ t('prices.perQty') }}</span>
              <input
                v-model.number="form.priceQuantity"
                type="number"
                inputmode="decimal"
                step="any"
                min="0"
                class="input"
                :aria-label="t('common.qty')"
              />
              <UnitInput
                v-model="form.priceUnit"
                input-id="ing-price-unit"
                :aria-label="t('common.unit')"
              />
            </div>
          </fieldset>

          <!-- Pack size -->
          <fieldset>
            <legend class="label">{{ t('pantry.sectionPack') }}</legend>
            <div class="grid grid-cols-2 gap-2">
              <input
                v-model.number="form.packQuantity"
                type="number"
                inputmode="decimal"
                step="any"
                min="0"
                class="input"
                :placeholder="t('pantry.packPlaceholder')"
                :aria-label="t('pantry.sectionPack')"
              />
              <UnitInput
                v-model="form.packUnit"
                input-id="ing-pack-unit"
                :aria-label="t('common.unit')"
              />
            </div>
            <button
              v-if="canCopyPriceAmount"
              type="button"
              class="mt-2 rounded-full px-3 py-1 text-sm text-slate-700 ring-1 ring-inset ring-slate-300 transition hover:bg-slate-100"
              @click="usePriceAmount"
            >
              {{
                t('pantry.packSameAsPrice', {
                  amount: `${priceAmount!.quantity} ${unitLabel(priceAmount!.unit || 'pieces')}`,
                })
              }}
            </button>
            <p class="mt-1.5 text-xs text-slate-500">{{ t('pantry.packHint') }}</p>
          </fieldset>

          <!-- Shelf life -->
          <fieldset>
            <legend class="label">{{ t('pantry.sectionShelf') }}</legend>
            <div class="grid grid-cols-2 gap-2">
              <input
                v-model.number="form.shelfValue"
                type="number"
                inputmode="numeric"
                step="any"
                min="0"
                class="input"
                :placeholder="t('pantry.shelfPlaceholder')"
                :aria-label="t('pantry.sectionShelf')"
              />
              <select v-model="form.shelfPeriod" class="input" :aria-label="t('common.unit')">
                <option v-for="p in periodOptions" :key="p.value" :value="p.value">
                  {{ p.label }}
                </option>
              </select>
            </div>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <button
                v-for="days in SHELF_PRESETS"
                :key="days"
                type="button"
                class="rounded-full px-3 py-1 text-sm ring-1 ring-inset transition"
                :class="
                  shelfLifeDays === days
                    ? 'bg-emerald-600 text-white ring-emerald-600'
                    : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-100'
                "
                @click="pickPreset(days)"
              >
                {{ formatShelfLife(days) }}
              </button>
              <button
                v-if="shelfLifeDays !== null"
                type="button"
                class="rounded-full px-3 py-1 text-sm text-slate-500 hover:bg-slate-100"
                @click="clearShelfLife"
              >
                ✕ {{ t('pantry.shelfClear') }}
              </button>
            </div>
            <p class="mt-1.5 text-xs" :class="shelfError ? 'text-red-600' : 'text-slate-500'">
              {{ shelfError || t('pantry.shelfHint') }}
            </p>
          </fieldset>

          <!-- Snack & Treat -->
          <fieldset>
            <legend class="label">{{ t('pantry.sectionSnack') }}</legend>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="kind in SNACK_KIND_OPTIONS"
                :key="kind ?? 'none'"
                type="button"
                class="rounded-full px-3 py-1 text-sm ring-1 ring-inset transition"
                :class="
                  form.snackKind === kind
                    ? 'bg-emerald-600 text-white ring-emerald-600'
                    : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-100'
                "
                :aria-pressed="form.snackKind === kind"
                @click="form.snackKind = kind"
              >
                {{
                  kind
                    ? `${SNACK_KIND_ICONS[kind]} ${t(`pantry.snackKinds.${kind}`)}`
                    : t('pantry.snackKinds.none')
                }}
              </button>
            </div>
            <div v-if="form.snackKind" class="mt-3 grid grid-cols-[1fr_1fr_4.5rem] items-end gap-2">
              <div>
                <label class="label text-xs" for="ing-serving">{{
                  t('pantry.servingLabel')
                }}</label>
                <input
                  id="ing-serving"
                  v-model.number="form.servingQuantity"
                  type="number"
                  inputmode="decimal"
                  step="any"
                  min="0"
                  class="input"
                  :placeholder="t('pantry.servingPlaceholder')"
                />
              </div>
              <UnitInput
                v-model="form.servingUnit"
                input-id="ing-serving-unit"
                :aria-label="t('common.unit')"
              />
              <div>
                <label class="label text-xs" for="ing-icon">{{ t('pantry.iconLabel') }}</label>
                <input
                  id="ing-icon"
                  v-model="form.icon"
                  class="input text-center"
                  maxlength="8"
                  autocomplete="off"
                  :placeholder="SNACK_KIND_ICONS[form.snackKind]"
                />
              </div>
            </div>
            <p class="mt-1.5 text-xs text-slate-500">{{ t('pantry.snackHint') }}</p>
          </fieldset>

          <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>
        </div>

        <div class="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button type="button" class="btn-secondary" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button type="submit" class="btn-primary" :disabled="!canSubmit">
            {{ saving ? t('common.saving') : isEdit ? t('pantry.save') : t('pantry.create') }}
          </button>
        </div>
      </form>
    </div>
  </Teleport>
</template>
