<script setup lang="ts">
import { SNACK_KIND_ICONS, shelfLifeBucket, type PantryIngredient } from '~/utils/pantry'

// One pantry ingredient as a mobile-friendly card. Quick stock edits (+/-,
// typed quantity, unit) happen right on the card; price and shelf life are
// edited in the ingredient dialog (`edit`). The card never mutates `item`
// itself: it emits, and the page (which owns the list) applies the change.
const props = defineProps<{
  item: PantryIngredient
  canEdit: boolean
  highlighted?: boolean
}>()

const emit = defineEmits<{
  adjust: [delta: number]
  setQuantity: [value: number]
  setUnit: [unit: string | null]
  edit: []
}>()

const { t } = useI18n()
const { ingredientName } = useIngredientName()
const { format } = useCurrency()
const { unitLabel } = useUnits()
const { formatShelfLife } = useShelfLife()

const inStock = computed(() => props.item.stockQuantity > 0)

// Short shelf lives are the ones worth noticing, so they get the warm colour.
const shelfClass = computed(() => {
  switch (shelfLifeBucket(props.item.shelfLifeDays)) {
    case 'short':
      return 'bg-amber-50 text-amber-800 ring-amber-200'
    case 'medium':
      return 'bg-sky-50 text-sky-800 ring-sky-200'
    default:
      return 'bg-slate-50 text-slate-600 ring-slate-200'
  }
})

// Commit typed quantities on change (blur / Enter), not per keystroke, so a
// half-typed "0." isn't normalised away under the cursor.
function onQuantityChange(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  emit('setQuantity', Number.isFinite(value) ? Math.max(0, value) : 0)
}
</script>

<template>
  <article
    class="card flex flex-col gap-3 p-4 transition"
    :class="[inStock ? '' : 'bg-slate-50/70', highlighted ? 'ring-2 ring-emerald-400' : '']"
  >
    <header class="flex items-start justify-between gap-2">
      <h3
        class="min-w-0 flex-1 break-words font-semibold leading-snug"
        :class="inStock ? 'text-slate-900' : 'text-slate-500'"
      >
        {{ ingredientName(item) }}
      </h3>
      <span
        class="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium"
        :class="inStock ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200/70 text-slate-600'"
      >
        {{ inStock ? t('pantry.stockIn') : t('pantry.stockOut') }}
      </span>
      <button
        v-if="canEdit"
        type="button"
        class="-mr-1 -mt-1 shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        :aria-label="t('pantry.editIngredient', { name: ingredientName(item) })"
        :title="t('common.edit')"
        @click="emit('edit')"
      >
        ✏️
      </button>
    </header>

    <!-- Stock -->
    <div v-if="canEdit" class="flex items-center gap-2">
      <button
        type="button"
        class="btn-secondary h-10 w-10 shrink-0 p-0 text-lg"
        :aria-label="t('pantry.decrease')"
        :disabled="!inStock"
        @click="emit('adjust', -1)"
      >
        −
      </button>
      <input
        :value="item.stockQuantity"
        type="number"
        inputmode="decimal"
        step="any"
        min="0"
        class="input w-16 px-1 text-center tabular-nums"
        :aria-label="t('pantry.quantityLabel', { name: ingredientName(item) })"
        @change="onQuantityChange"
      />
      <button
        type="button"
        class="btn-secondary h-10 w-10 shrink-0 p-0 text-lg"
        :aria-label="t('pantry.increase')"
        @click="emit('adjust', 1)"
      >
        +
      </button>
      <div class="min-w-0 flex-1">
        <UnitInput
          :model-value="item.stockUnit ?? ''"
          :input-id="`stock-unit-${item.id}`"
          :aria-label="t('pantry.unitLabelFor', { name: ingredientName(item) })"
          @update:model-value="emit('setUnit', $event || null)"
        />
      </div>
    </div>
    <p v-else class="text-2xl font-semibold tabular-nums text-slate-900">
      {{ item.stockQuantity }}
      <span class="text-base font-normal text-slate-500">{{ unitLabel(item.stockUnit) }}</span>
    </p>

    <!-- Facts: shelf life + price. Editors get a nudge to fill in what's missing. -->
    <div class="mt-auto flex flex-wrap gap-1.5 text-xs">
      <span
        v-if="item.shelfLifeDays"
        class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 ring-inset"
        :class="shelfClass"
      >
        ⏳ {{ t('pantry.freshFor', { period: formatShelfLife(item.shelfLifeDays) }) }}
      </span>
      <button
        v-else-if="canEdit"
        type="button"
        class="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-slate-400 hover:border-slate-400 hover:text-slate-600"
        @click="emit('edit')"
      >
        ⏳ {{ t('pantry.setShelfLife') }}
      </button>

      <span
        v-if="item.price !== null"
        class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200"
      >
        💰 {{ format(item.price) }} / {{ item.priceQuantity }} {{ unitLabel(item.priceUnit) }}
      </span>
      <button
        v-else-if="canEdit"
        type="button"
        class="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-slate-400 hover:border-slate-400 hover:text-slate-600"
        @click="emit('edit')"
      >
        💰 {{ t('pantry.setPrice') }}
      </button>

      <span
        v-if="item.snackKind"
        class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 ring-inset"
        :class="
          item.snackKind === 'treat'
            ? 'bg-rose-50 text-rose-700 ring-rose-200'
            : 'bg-lime-50 text-lime-800 ring-lime-200'
        "
      >
        {{ item.icon || SNACK_KIND_ICONS[item.snackKind] }}
        {{ t(`pantry.snackKinds.${item.snackKind}`) }}
        <template v-if="item.servingQuantity"
          >· {{ item.servingQuantity }} {{ unitLabel(item.servingUnit) }}</template
        >
      </span>
    </div>
  </article>
</template>
