<script setup lang="ts">
// Combined Stock page: one row per house ingredient carrying both pantry stock
// and its typical price (the ingredients catalog is the single source of truth).
// There is intentionally no delete button — rows persist with the house.
interface Ingredient {
  id: string
  name: string
  stockQuantity: number
  stockUnit: string | null
  price: number | null
  priceQuantity: number | null
  priceUnit: string | null
}

import type { DataTableColumn } from '~/components/DataTable.vue'

const { t } = useI18n()
const { canEdit } = useHouse()
const { currency, format } = useCurrency()
const { unitLabel, unitOptions } = useUnits()
// `deep: true` is required: this page edits row properties in place (stock +/-,
// price, units) and intentionally avoids refresh() to keep input focus. Nuxt's
// default shallow data ref wouldn't react to those nested mutations, so the
// table would only update on a full reload.
const { data: items, pending, refresh } = await useFetch<Ingredient[]>('/api/ingredients', {
  default: () => [],
  deep: true,
})

const newItem = reactive({ name: '', quantity: 1, unit: '', price: null as number | null, priceQuantity: 1, priceUnit: '' })
const saving = ref(false)
const errorMsg = ref('')

// Normalize an optional numeric price: empty/NaN clears it (null).
function toPrice(value: number | null): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : Number(value)
}

async function addItem() {
  if (!newItem.name.trim()) return
  errorMsg.value = ''
  saving.value = true
  try {
    await $fetch('/api/ingredients', {
      method: 'POST',
      body: {
        name: newItem.name.trim(),
        stockQuantity: Number(newItem.quantity) || 0,
        stockUnit: newItem.unit.trim() || null,
        price: toPrice(newItem.price),
        priceQuantity: Number(newItem.priceQuantity) > 0 ? Number(newItem.priceQuantity) : 1,
        priceUnit: newItem.priceUnit.trim() || null,
      },
    })
    newItem.name = ''
    newItem.quantity = 1
    newItem.unit = ''
    newItem.price = null
    newItem.priceQuantity = 1
    newItem.priceUnit = ''
    await refresh()
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('pantry.couldNotAdd')
  } finally {
    saving.value = false
  }
}

// Send the current stock + price facets for a single row. This mutates only the
// server; the local `items` array is already the source of truth (bound via
// v-model / adjusted in place), so we deliberately do NOT call refresh() here —
// that would re-fetch and re-render the whole table, dropping input focus.
async function save(item: Ingredient) {
  try {
    await $fetch(`/api/ingredients/${item.id}`, {
      method: 'PATCH',
      body: {
        stockQuantity: Math.max(0, Number(item.stockQuantity) || 0),
        stockUnit: item.stockUnit?.trim() ? item.stockUnit.trim() : null,
        price: toPrice(item.price),
        priceQuantity: Number(item.priceQuantity) > 0 ? Number(item.priceQuantity) : 1,
        priceUnit: item.priceUnit?.trim() ? item.priceUnit.trim() : null,
      },
    })
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('common.somethingWrong')
  }
}

// Per-row debounce: rapid edits (typing a price, tapping +/-) coalesce into a
// single silent request instead of one-per-keystroke with a full reload.
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>()

function scheduleSave(item: Ingredient) {
  errorMsg.value = ''
  const pending = saveTimers.get(item.id)
  if (pending) clearTimeout(pending)
  saveTimers.set(
    item.id,
    setTimeout(() => {
      saveTimers.delete(item.id)
      void save(item)
    }, 500),
  )
}

// Flush any pending debounced saves so nothing is lost on navigation/unmount.
onBeforeUnmount(() => {
  for (const [id, timer] of saveTimers) {
    clearTimeout(timer)
    const item = items.value.find((i) => i.id === id)
    if (item) void save(item)
  }
  saveTimers.clear()
})

function adjust(item: Ingredient, delta: number) {
  item.stockQuantity = Math.max(0, Number(item.stockQuantity) + delta)
  scheduleSave(item)
}

// --- Filtering (owned here; DataTable owns sorting) ---
const search = ref('')
// '' = all units, 'none' = items without a stock unit, otherwise a unit code.
const unitFilter = ref('')

const filteredItems = computed(() => {
  const q = search.value.trim().toLowerCase()
  const unit = unitFilter.value
  return items.value.filter((it) => {
    if (q && !it.name.toLowerCase().includes(q)) return false
    if (unit === 'none' && it.stockUnit) return false
    if (unit && unit !== 'none' && it.stockUnit !== unit) return false
    return true
  })
})

const columns = computed<DataTableColumn<Ingredient>[]>(() => [
  { key: 'name', label: t('common.name'), sortable: true, sortAccessor: (r) => r.name.toLowerCase() },
  { key: 'stock', label: t('pantry.stockLabel'), sortable: true, sortAccessor: (r) => r.stockQuantity },
  {
    key: 'price',
    label: t('prices.priceLabel', { currency: currency.value }),
    sortable: true,
    sortAccessor: (r) => r.price,
  },
])
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">{{ t('pantry.title') }}</h1>
      <p class="mt-1 text-slate-500">{{ t('pantry.subtitle') }}</p>
    </div>

    <p v-if="!canEdit" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
      {{ t('house.viewerReadonly') }}
    </p>

    <form v-if="canEdit" class="card flex flex-wrap items-end gap-2" @submit.prevent="addItem">
      <div class="flex-1 min-w-[10rem]">
        <label class="label" for="name">{{ t('pantry.itemLabel') }}</label>
        <input id="name" v-model="newItem.name" class="input" :placeholder="t('pantry.itemPlaceholder')" />
      </div>
      <div class="w-20">
        <label class="label" for="qty">{{ t('common.qty') }}</label>
        <input id="qty" v-model.number="newItem.quantity" type="number" step="any" min="0" class="input" />
      </div>
      <div class="w-24">
        <label class="label" for="unit">{{ t('common.unit') }}</label>
        <UnitInput v-model="newItem.unit" input-id="unit" :placeholder="t('pantry.unitPlaceholder')" />
      </div>
      <div class="w-28">
        <label class="label" for="price">{{ t('prices.priceLabel', { currency }) }}</label>
        <div class="relative">
          <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2 text-xs font-medium text-slate-400">
            {{ currency }}
          </span>
          <input id="price" v-model.number="newItem.price" type="number" step="any" min="0" class="input pl-11" :placeholder="t('prices.pricePlaceholder')" />
        </div>
      </div>
      <div class="w-16">
        <label class="label" for="per">{{ t('prices.perQty') }}</label>
        <input id="per" v-model.number="newItem.priceQuantity" type="number" step="any" min="0" class="input" />
      </div>
      <div class="w-24">
        <label class="label" for="price-unit">{{ t('common.unit') }}</label>
        <UnitInput v-model="newItem.priceUnit" input-id="price-unit" :placeholder="t('recipeForm.unitPlaceholder')" />
      </div>
      <button type="submit" class="btn-primary" :disabled="saving || !newItem.name.trim()">{{ t('common.add') }}</button>
    </form>

    <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

    <p v-if="pending" class="text-slate-500">{{ t('common.loading') }}</p>

    <div v-else-if="items.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">🥫</div>
      <p class="mt-2">{{ t('pantry.empty') }}</p>
    </div>

    <template v-else>
      <!-- Filter toolbar -->
      <div class="flex flex-wrap items-end gap-2">
        <div class="flex-1 min-w-[12rem]">
          <label class="label" for="search">{{ t('pantry.searchLabel') }}</label>
          <input id="search" v-model="search" class="input" :placeholder="t('pantry.searchPlaceholder')" />
        </div>
        <div class="w-40">
          <label class="label" for="unit-filter">{{ t('pantry.filterUnit') }}</label>
          <select id="unit-filter" v-model="unitFilter" class="input">
            <option value="">{{ t('pantry.allUnits') }}</option>
            <option value="none">{{ t('pantry.noUnit') }}</option>
            <option v-for="u in unitOptions" :key="u.code" :value="u.code">{{ u.label }}</option>
          </select>
        </div>
      </div>

      <DataTable
        :columns="columns"
        :rows="filteredItems"
        row-key="id"
        initial-sort-key="name"
        :empty-text="t('pantry.noMatches')"
      >
        <template #cell-name="{ row }">
          <span class="font-medium text-slate-800">{{ row.name }}</span>
        </template>

        <template #cell-stock="{ row }">
          <div class="flex items-center gap-2">
            <template v-if="canEdit">
              <button class="btn-secondary px-2 py-1" @click="adjust(row, -1)">−</button>
              <span class="w-10 text-center tabular-nums">{{ row.stockQuantity }}</span>
              <button class="btn-secondary px-2 py-1" @click="adjust(row, 1)">+</button>
              <div class="w-24">
                <UnitInput v-model="row.stockUnit" :input-id="`stock-unit-${row.id}`" @change="scheduleSave(row)" />
              </div>
            </template>
            <span v-else class="tabular-nums">
              {{ row.stockQuantity }} <span class="text-slate-400">{{ unitLabel(row.stockUnit) }}</span>
            </span>
          </div>
        </template>

        <template #cell-price="{ row }">
          <div v-if="canEdit" class="flex items-center gap-2">
            <div class="relative w-28">
              <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2 text-xs font-medium text-slate-400">
                {{ currency }}
              </span>
              <input
                v-model.number="row.price"
                type="number"
                step="any"
                min="0"
                class="input pl-11"
                :placeholder="t('prices.pricePlaceholder')"
                @input="scheduleSave(row)"
              />
            </div>
            <span class="text-slate-400">/</span>
            <div class="w-16">
              <input
                v-model.number="row.priceQuantity"
                type="number"
                step="any"
                min="0"
                class="input"
                @input="scheduleSave(row)"
              />
            </div>
            <div class="w-24">
              <UnitInput v-model="row.priceUnit" :input-id="`price-unit-${row.id}`" @change="scheduleSave(row)" />
            </div>
          </div>
          <span v-else-if="row.price !== null" class="text-slate-500">
            {{ format(row.price) }} / {{ row.priceQuantity }} {{ unitLabel(row.priceUnit) }}
          </span>
        </template>
      </DataTable>
    </template>
  </div>
</template>
