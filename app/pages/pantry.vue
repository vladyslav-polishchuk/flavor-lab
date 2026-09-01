<script setup lang="ts">
const { t } = useI18n()
const { canEdit } = useHouse()
const { unitLabel } = useUnits()
const { data: items, pending, refresh } = await useFetch('/api/stock', { default: () => [] })

const newItem = reactive({ name: '', quantity: 1, unit: '' })
const adding = ref(false)
const errorMsg = ref('')

async function addItem() {
  if (!newItem.name.trim()) return
  errorMsg.value = ''
  adding.value = true
  try {
    await $fetch('/api/stock', {
      method: 'POST',
      body: {
        name: newItem.name.trim(),
        quantity: Number(newItem.quantity) || 0,
        unit: newItem.unit.trim() || null,
      },
    })
    newItem.name = ''
    newItem.quantity = 1
    newItem.unit = ''
    await refresh()
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('pantry.couldNotAdd')
  } finally {
    adding.value = false
  }
}

async function adjust(item: any, delta: number) {
  const next = Math.max(0, Number(item.quantity) + delta)
  await $fetch(`/api/stock/${item.id}`, {
    method: 'PUT',
    body: { quantity: next, unit: item.unit ?? null },
  })
  await refresh()
}

async function remove(id: string) {
  await $fetch(`/api/stock/${id}`, { method: 'DELETE' })
  await refresh()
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
      <div class="w-24">
        <label class="label" for="qty">{{ t('common.qty') }}</label>
        <input id="qty" v-model.number="newItem.quantity" type="number" step="any" min="0" class="input" />
      </div>
      <div class="w-28">
        <label class="label" for="unit">{{ t('common.unit') }}</label>
        <UnitInput v-model="newItem.unit" input-id="unit" :placeholder="t('pantry.unitPlaceholder')" />
      </div>
      <button type="submit" class="btn-primary" :disabled="adding || !newItem.name.trim()">{{ t('common.add') }}</button>
    </form>

    <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

    <p v-if="pending" class="text-slate-500">{{ t('common.loading') }}</p>

    <div v-else-if="items.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">🥫</div>
      <p class="mt-2">{{ t('pantry.empty') }}</p>
    </div>

    <div v-else class="card divide-y divide-slate-100 p-0">
      <div v-for="item in items" :key="item.id" class="flex items-center justify-between gap-3 px-5 py-3">
        <span class="font-medium text-slate-800">{{ item.name }}</span>
        <div class="flex items-center gap-3">
          <div class="flex items-center gap-2">
            <button v-if="canEdit" class="btn-secondary px-2 py-1" @click="adjust(item, -1)">−</button>
            <span class="w-16 text-center tabular-nums">
              {{ item.quantity }} <span class="text-slate-400">{{ unitLabel(item.unit) }}</span>
            </span>
            <button v-if="canEdit" class="btn-secondary px-2 py-1" @click="adjust(item, 1)">+</button>
          </div>
          <button v-if="canEdit" class="btn-danger" @click="remove(item.id)">✕</button>
        </div>
      </div>
    </div>
  </div>
</template>
