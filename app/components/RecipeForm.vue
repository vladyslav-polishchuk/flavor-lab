<script setup lang="ts">
interface IngredientRow {
  name: string
  quantity: number | null
  unit: string | null
}
interface RecipePayload {
  title: string
  description: string
  instructions: string
  ingredients: IngredientRow[]
}

const props = defineProps<{
  initial?: Partial<RecipePayload>
  submitLabel?: string
  saving?: boolean
}>()

const emit = defineEmits<{ submit: [payload: RecipePayload] }>()

const title = ref(props.initial?.title ?? '')
const description = ref(props.initial?.description ?? '')
const instructions = ref(props.initial?.instructions ?? '')
const ingredients = ref<IngredientRow[]>(
  props.initial?.ingredients?.length
    ? props.initial.ingredients.map((i) => ({ ...i }))
    : [{ name: '', quantity: null, unit: '' }],
)

function addRow() {
  ingredients.value.push({ name: '', quantity: null, unit: '' })
}
function removeRow(index: number) {
  ingredients.value.splice(index, 1)
}

function onSubmit() {
  emit('submit', {
    title: title.value.trim(),
    description: description.value.trim(),
    instructions: instructions.value.trim(),
    ingredients: ingredients.value
      .filter((i) => i.name.trim().length > 0)
      .map((i) => ({
        name: i.name.trim(),
        quantity: i.quantity === null || Number.isNaN(i.quantity) ? null : Number(i.quantity),
        unit: i.unit?.trim() ? i.unit.trim() : null,
      })),
  })
}
</script>

<template>
  <form class="space-y-6" @submit.prevent="onSubmit">
    <div class="card space-y-4">
      <div>
        <label class="label" for="title">Title</label>
        <input id="title" v-model="title" required class="input" placeholder="Grandma's tomato soup" />
      </div>
      <div>
        <label class="label" for="description">Description</label>
        <input id="description" v-model="description" class="input" placeholder="A cozy weeknight classic" />
      </div>
      <div>
        <label class="label" for="instructions">Instructions</label>
        <textarea id="instructions" v-model="instructions" rows="5" class="input" placeholder="Step by step…" />
      </div>
    </div>

    <div class="card space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="font-semibold text-slate-900">Ingredients</h2>
        <button type="button" class="btn-secondary" @click="addRow">+ Add</button>
      </div>

      <div v-for="(row, index) in ingredients" :key="index" class="flex items-end gap-2">
        <div class="flex-1">
          <label class="label" :for="`ing-name-${index}`">Name</label>
          <input :id="`ing-name-${index}`" v-model="row.name" class="input" placeholder="Flour" />
        </div>
        <div class="w-20">
          <label class="label" :for="`ing-qty-${index}`">Qty</label>
          <input :id="`ing-qty-${index}`" v-model.number="row.quantity" type="number" step="any" min="0" class="input" />
        </div>
        <div class="w-24">
          <label class="label" :for="`ing-unit-${index}`">Unit</label>
          <input :id="`ing-unit-${index}`" v-model="row.unit" class="input" placeholder="g" />
        </div>
        <button
          type="button"
          class="btn-danger mb-0.5"
          :disabled="ingredients.length === 1"
          @click="removeRow(index)"
        >
          ✕
        </button>
      </div>
    </div>

    <div class="flex justify-end gap-2">
      <slot name="actions" />
      <button type="submit" class="btn-primary" :disabled="saving || !title.trim()">
        {{ saving ? 'Saving…' : (submitLabel ?? 'Save recipe') }}
      </button>
    </div>
  </form>
</template>
