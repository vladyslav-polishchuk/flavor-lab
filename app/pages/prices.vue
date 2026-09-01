<script setup lang="ts">
interface PriceItem {
  id: string
  name: string
  price: number
  quantity: number
  unit: string | null
  updated_at: string
}

const { t } = useI18n()
const { canEdit } = useHouse()
const { currency, format } = useCurrency()
const { unitLabel } = useUnits()
const { data: items, pending, refresh } = await useFetch<PriceItem[]>('/api/ingredient-prices', {
  default: () => [],
})

const newItem = reactive({ name: '', price: 0, quantity: 1, unit: '' })
const saving = ref(false)
const errorMsg = ref('')

async function save(body: { name: string; price: number; quantity: number; unit: string | null }) {
  errorMsg.value = ''
  saving.value = true
  try {
    await $fetch('/api/ingredient-prices', { method: 'PUT', body })
    await refresh()
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('common.somethingWrong')
  } finally {
    saving.value = false
  }
}

async function addItem() {
  if (!newItem.name.trim()) return
  await save({
    name: newItem.name.trim(),
    price: Number(newItem.price) || 0,
    quantity: Number(newItem.quantity) > 0 ? Number(newItem.quantity) : 1,
    unit: newItem.unit.trim() || null,
  })
  newItem.name = ''
  newItem.price = 0
  newItem.quantity = 1
  newItem.unit = ''
}

async function updateItem(item: PriceItem) {
  await save({
    name: item.name,
    price: Number(item.price) || 0,
    quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
    unit: item.unit?.trim() ? item.unit.trim() : null,
  })
}

async function remove(id: string) {
  await $fetch(`/api/ingredient-prices/${id}`, { method: 'DELETE' })
  await refresh()
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">{{ t('prices.title') }}</h1>
      <p class="mt-1 text-slate-500">{{ t('prices.subtitle') }}</p>
    </div>

    <p v-if="!canEdit" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
      {{ t('house.viewerReadonly') }}
    </p>

    <form v-if="canEdit" class="card flex flex-wrap items-end gap-2" @submit.prevent="addItem">
      <div class="flex-1 min-w-[10rem]">
        <label class="label" for="p-name">{{ t('common.name') }}</label>
        <input id="p-name" v-model="newItem.name" class="input" :placeholder="t('prices.namePlaceholder')" />
      </div>
      <div class="w-28">
        <label class="label" for="p-price">{{ t('prices.priceLabel', { currency }) }}</label>
        <input id="p-price" v-model.number="newItem.price" type="number" step="any" min="0" class="input" />
      </div>
      <div class="w-20">
        <label class="label" for="p-qty">{{ t('prices.perQty') }}</label>
        <input id="p-qty" v-model.number="newItem.quantity" type="number" step="any" min="0" class="input" />
      </div>
      <div class="w-28">
        <label class="label" for="p-unit">{{ t('common.unit') }}</label>
        <UnitInput v-model="newItem.unit" input-id="p-unit" :placeholder="t('recipeForm.unitPlaceholder')" />
      </div>
      <button type="submit" class="btn-primary" :disabled="saving || !newItem.name.trim()">{{ t('common.add') }}</button>
    </form>

    <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

    <p v-if="pending" class="text-slate-500">{{ t('common.loading') }}</p>

    <div v-else-if="items.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">🏷️</div>
      <p class="mt-2">{{ t('prices.empty') }}</p>
    </div>

    <div v-else class="card divide-y divide-slate-100 p-0">
      <div v-for="item in items" :key="item.id" class="flex flex-wrap items-center gap-3 px-5 py-3">
        <span class="flex-1 min-w-[8rem] font-medium text-slate-800">{{ item.name }}</span>
        <template v-if="canEdit">
          <div class="w-24">
            <input
              v-model.number="item.price"
              type="number"
              step="any"
              min="0"
              class="input"
              @change="updateItem(item)"
            />
          </div>
          <span class="text-slate-400">/</span>
          <div class="w-16">
            <input
              v-model.number="item.quantity"
              type="number"
              step="any"
              min="0"
              class="input"
              @change="updateItem(item)"
            />
          </div>
          <div class="w-24">
            <UnitInput v-model="item.unit" :input-id="`price-unit-${item.id}`" @change="updateItem(item)" />
          </div>
          <button class="btn-danger" @click="remove(item.id)">✕</button>
        </template>
        <template v-else>
          <span class="text-slate-500">
            {{ format(item.price) }} / {{ item.quantity }} {{ unitLabel(item.unit) }}
          </span>
        </template>
      </div>
    </div>
  </div>
</template>
