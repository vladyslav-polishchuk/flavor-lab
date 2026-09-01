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

const { t } = useI18n()
const { canEdit } = useHouse()
const { currency, format } = useCurrency()
const { unitLabel } = useUnits()
const { data: items, pending, refresh } = await useFetch<Ingredient[]>('/api/ingredients', {
  default: () => [],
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

async function patch(item: Ingredient, body: Record<string, unknown>) {
  errorMsg.value = ''
  try {
    await $fetch(`/api/ingredients/${item.id}`, { method: 'PATCH', body })
    await refresh()
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('common.somethingWrong')
  }
}

async function adjust(item: Ingredient, delta: number) {
  const next = Math.max(0, Number(item.stockQuantity) + delta)
  await patch(item, { stockQuantity: next })
}

async function updatePrice(item: Ingredient) {
  await patch(item, {
    price: toPrice(item.price),
    priceQuantity: Number(item.priceQuantity) > 0 ? Number(item.priceQuantity) : 1,
    priceUnit: item.priceUnit?.trim() ? item.priceUnit.trim() : null,
  })
}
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
      <div class="w-24">
        <label class="label" for="price">{{ t('prices.priceLabel', { currency }) }}</label>
        <input id="price" v-model.number="newItem.price" type="number" step="any" min="0" class="input" :placeholder="t('prices.pricePlaceholder')" />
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

    <div v-else class="card divide-y divide-slate-100 p-0">
      <div v-for="item in items" :key="item.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
        <span class="flex-1 min-w-[8rem] font-medium text-slate-800">{{ item.name }}</span>

        <!-- Pantry stock -->
        <div class="flex items-center gap-2">
          <button v-if="canEdit" class="btn-secondary px-2 py-1" @click="adjust(item, -1)">−</button>
          <span class="w-16 text-center tabular-nums">
            {{ item.stockQuantity }} <span class="text-slate-400">{{ unitLabel(item.stockUnit) }}</span>
          </span>
          <button v-if="canEdit" class="btn-secondary px-2 py-1" @click="adjust(item, 1)">+</button>
        </div>

        <!-- Typical price -->
        <template v-if="canEdit">
          <div class="w-24">
            <input
              v-model.number="item.price"
              type="number"
              step="any"
              min="0"
              class="input"
              :placeholder="t('prices.pricePlaceholder')"
              @change="updatePrice(item)"
            />
          </div>
          <span class="text-slate-400">/</span>
          <div class="w-16">
            <input
              v-model.number="item.priceQuantity"
              type="number"
              step="any"
              min="0"
              class="input"
              @change="updatePrice(item)"
            />
          </div>
          <div class="w-24">
            <UnitInput v-model="item.priceUnit" :input-id="`price-unit-${item.id}`" @change="updatePrice(item)" />
          </div>
        </template>
        <template v-else>
          <span v-if="item.price !== null" class="text-slate-500">
            {{ format(item.price) }} / {{ item.priceQuantity }} {{ unitLabel(item.priceUnit) }}
          </span>
        </template>
      </div>
    </div>
  </div>
</template>
