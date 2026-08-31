<script setup lang="ts">
const { data: recipes } = await useFetch('/api/recipes', { default: () => [] })
const { data: list, pending, refresh } = await useFetch('/api/shopping-list', { default: () => [] })

const selected = ref<string[]>([])
const generating = ref(false)
const errorMsg = ref('')

function toggleSelect(id: string) {
  const i = selected.value.indexOf(id)
  if (i === -1) selected.value.push(id)
  else selected.value.splice(i, 1)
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
    errorMsg.value = err?.statusMessage || err?.message || 'Could not generate list.'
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
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Shopping list</h1>
      <p class="mt-1 text-slate-500">
        Pick recipes to cook — we'll list what you need to buy after subtracting your pantry.
      </p>
    </div>

    <div class="card space-y-3">
      <h2 class="font-semibold text-slate-900">Generate from recipes</h2>
      <p v-if="recipes.length === 0" class="text-sm text-slate-500">Add some recipes first.</p>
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
          {{ generating ? 'Generating…' : 'Generate list' }}
        </button>
        <span class="text-xs text-slate-400">Replaces your current list.</span>
      </div>
    </div>

    <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

    <p v-if="pending" class="text-slate-500">Loading…</p>

    <div v-else-if="list.length === 0" class="card text-center text-slate-500">
      <div class="text-4xl">🛒</div>
      <p class="mt-2">Nothing to buy. Generate a list from your recipes.</p>
    </div>

    <div v-else class="card divide-y divide-slate-100 p-0">
      <label
        v-for="item in list"
        :key="item.id"
        class="flex cursor-pointer items-center justify-between gap-3 px-5 py-3"
      >
        <span class="flex items-center gap-3">
          <input
            type="checkbox"
            :checked="item.checked"
            class="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            @change="toggleChecked(item)"
          />
          <span :class="item.checked ? 'text-slate-400 line-through' : 'text-slate-800'">
            {{ item.name }}
            <span class="text-slate-400">
              {{ item.quantity !== null ? item.quantity : '' }} {{ item.unit ?? '' }}
            </span>
          </span>
        </span>
        <button class="btn-danger" @click.prevent="remove(item.id)">✕</button>
      </label>
    </div>
  </div>
</template>
