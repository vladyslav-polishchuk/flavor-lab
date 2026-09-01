<script setup lang="ts">
const { t } = useI18n()
const { canEdit } = useHouse()
const { unitLabel } = useUnits()
const { data: recipes } = await useFetch('/api/recipes', { default: () => [] })
// Existing house ingredients power the manual-add autocomplete; picking an
// existing name reuses that catalog row, while free text creates a new one.
const { data: ingredients, refresh: refreshIngredients } = await useFetch('/api/ingredients', {
  default: () => [],
})
// `deep: true` so inline quantity edits on a row stay reactive without a full
// refresh (which would drop input focus / reorder the list).
const { data: list, pending, refresh } = await useFetch('/api/shopping-list', {
  default: () => [],
  deep: true,
})

// Sorted, de-duplicated ingredient names for the autocomplete datalist.
const ingredientNames = computed(() =>
  [...new Set((ingredients.value as any[]).map((i) => i.name).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  ),
)

const selected = ref<string[]>([])
const generating = ref(false)
const errorMsg = ref('')

// Manual add form.
const newItem = reactive({ name: '', quantity: null as number | null, unit: '' })
const adding = ref(false)

function toggleSelect(id: string) {
  const i = selected.value.indexOf(id)
  if (i === -1) selected.value.push(id)
  else selected.value.splice(i, 1)
}

async function addItem() {
  if (!newItem.name.trim()) return
  errorMsg.value = ''
  adding.value = true
  try {
    await $fetch('/api/shopping-list', {
      method: 'POST',
      body: {
        name: newItem.name.trim(),
        quantity: typeof newItem.quantity === 'number' && !Number.isNaN(newItem.quantity) ? newItem.quantity : null,
        unit: newItem.unit.trim() || null,
      },
    })
    newItem.name = ''
    newItem.quantity = null
    newItem.unit = ''
    // Refresh both the list and the ingredient catalog so a newly created
    // ingredient shows up in the autocomplete.
    await Promise.all([refresh(), refreshIngredients()])
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('shoppingList.couldNotAdd')
  } finally {
    adding.value = false
  }
}

// Persist an inline quantity edit. The quantity is what gets added to stock
// when the item is checked, so editing it before checking covers the
// "needed 1, bought a 10-pack" case.
async function updateQuantity(item: any) {
  const qty = typeof item.quantity === 'number' && !Number.isNaN(item.quantity) ? Math.max(0, item.quantity) : null
  item.quantity = qty
  try {
    await $fetch(`/api/shopping-list/${item.id}`, {
      method: 'PATCH',
      body: { quantity: qty },
    })
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('common.somethingWrong')
  }
}

async function generate() {
  if (selected.value.length === 0) return
  errorMsg.value = ''
  generating.value = true
  try {
    await $fetch('/api/shopping-list/generate', {
      method: 'POST',
      body: { recipeIds: selected.value },
    })
    await refresh()
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('shoppingList.couldNotGenerate')
  } finally {
    generating.value = false
  }
}

async function toggleChecked(item: any) {
  await $fetch(`/api/shopping-list/${item.id}`, {
    method: 'PATCH',
    body: { checked: !item.checked },
  })
  await refresh()
}

async function remove(id: string) {
  await $fetch(`/api/shopping-list/${id}`, { method: 'DELETE' })
  await refresh()
}

async function removeAll() {
  if (!confirm(t('shoppingList.confirmDeleteAll'))) return
  await $fetch('/api/shopping-list', { method: 'DELETE' })
  await refresh()
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">{{ t('shoppingList.title') }}</h1>
      <p class="mt-1 text-slate-500">
        {{ t('shoppingList.subtitle') }}
      </p>
    </div>

    <p v-if="!canEdit" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
      {{ t('house.viewerReadonly') }}
    </p>

    <div v-if="canEdit" class="card space-y-3">
      <h2 class="font-semibold text-slate-900">{{ t('shoppingList.generateFrom') }}</h2>
      <p v-if="recipes.length === 0" class="text-sm text-slate-500">{{ t('shoppingList.addRecipesFirst') }}</p>
      <div v-else class="flex flex-wrap gap-2">
        <button
          v-for="r in recipes"
          :key="r.id"
          type="button"
          class="rounded-full px-3 py-1.5 text-sm font-medium transition"
          :class="selected.includes(r.id)
            ? 'bg-emerald-600 text-white'
            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'"
          @click="toggleSelect(r.id)"
        >
          {{ r.title }}
        </button>
      </div>
      <div class="flex items-center gap-3">
        <button class="btn-primary" :disabled="generating || selected.length === 0" @click="generate">
          {{ generating ? t('shoppingList.generating') : t('shoppingList.generateList') }}
        </button>
        <span class="text-xs text-slate-400">{{ t('shoppingList.replaces') }}</span>
      </div>
    </div>

    <form v-if="canEdit" class="card flex flex-wrap items-end gap-2" @submit.prevent="addItem">
      <h2 class="w-full font-semibold text-slate-900">{{ t('shoppingList.addItem') }}</h2>
      <div class="flex-1 min-w-[10rem]">
        <label class="label" for="item-name">{{ t('common.name') }}</label>
        <input
          id="item-name"
          v-model="newItem.name"
          class="input"
          list="shopping-item-names"
          autocomplete="off"
          :placeholder="t('shoppingList.itemNamePlaceholder')"
        />
        <datalist id="shopping-item-names">
          <option v-for="name in ingredientNames" :key="name" :value="name" />
        </datalist>
      </div>
      <div class="w-20">
        <label class="label" for="item-qty">{{ t('common.qty') }}</label>
        <input id="item-qty" v-model.number="newItem.quantity" type="number" step="any" min="0" class="input" />
      </div>
      <div class="w-24">
        <label class="label" for="item-unit">{{ t('common.unit') }}</label>
        <UnitInput v-model="newItem.unit" input-id="item-unit" />
      </div>
      <button type="submit" class="btn-primary" :disabled="adding || !newItem.name.trim()">{{ t('shoppingList.addToList') }}</button>
    </form>

    <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

    <p v-if="pending" class="text-slate-500">{{ t('common.loading') }}</p>

    <div v-else-if="list.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">🛒</div>
      <p class="mt-2">{{ t('shoppingList.empty') }}</p>
    </div>

    <div v-else class="space-y-3">
      <div class="flex items-center justify-between gap-3">
        <p v-if="canEdit" class="text-xs text-slate-400">{{ t('shoppingList.addedToStockHint') }}</p>
        <button v-if="canEdit" class="btn-danger" @click="removeAll">{{ t('shoppingList.deleteAll') }}</button>
      </div>

      <div class="card divide-y divide-slate-100 p-0">
      <label
        v-for="item in list"
        :key="item.id"
        class="flex cursor-pointer items-center justify-between gap-3 px-5 py-3"
      >
        <span class="flex items-center gap-3">
          <input
            type="checkbox"
            :checked="item.checked"
            :disabled="!canEdit"
            class="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 disabled:opacity-50"
            @change="toggleChecked(item)"
          />
          <span :class="item.checked ? 'text-slate-400 line-through' : 'text-slate-800'">
            {{ item.name }}
            <span v-if="item.source === 'manual'" class="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500 align-middle">
              {{ t('shoppingList.manualTag') }}
            </span>
          </span>
        </span>
        <span class="flex items-center gap-3">
          <template v-if="canEdit && !item.checked">
            <input
              v-model.number="item.quantity"
              type="number"
              step="any"
              min="0"
              class="input w-20 py-1 text-right"
              :placeholder="t('common.qty')"
              @click.prevent.stop
              @change="updateQuantity(item)"
            />
            <span class="w-12 text-sm text-slate-400">{{ unitLabel(item.unit) }}</span>
          </template>
          <span v-else class="text-sm text-slate-400">
            {{ item.quantity !== null ? item.quantity : '' }} {{ unitLabel(item.unit) }}
          </span>
          <button v-if="canEdit" class="btn-danger" @click.prevent="remove(item.id)">✕</button>
        </span>
      </label>
      </div>
    </div>
  </div>
</template>
