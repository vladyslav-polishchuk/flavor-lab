<script setup lang="ts">
interface IngredientRow {
  name: string
  quantity: number | null
  unit: string | null
}
interface RecipeImage {
  path: string
  url: string
}
interface RecipePayload {
  title: string
  description: string
  instructions: string
  ingredients: IngredientRow[]
  images: RecipeImage[]
}

const MAX_IMAGES = 3

const props = defineProps<{
  initial?: Partial<RecipePayload>
  submitLabel?: string
  saving?: boolean
}>()

const emit = defineEmits<{ submit: [payload: Omit<RecipePayload, 'images'> & { imagePaths: string[] }] }>()

const title = ref(props.initial?.title ?? '')
const description = ref(props.initial?.description ?? '')
const instructions = ref(props.initial?.instructions ?? '')
const ingredients = ref<IngredientRow[]>(
  props.initial?.ingredients?.length
    ? props.initial.ingredients.map((i) => ({ ...i }))
    : [{ name: '', quantity: null, unit: '' }],
)

const images = ref<RecipeImage[]>(props.initial?.images ? props.initial.images.map((i) => ({ ...i })) : [])
const imageInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const imageError = ref('')
const generating = ref(false)
const imageGenError = ref('')

// Generated images live in a `generated/` subfolder, so their presence marks
// that this recipe already has its one allowed AI image.
const hasGeneratedImage = computed(() => images.value.some((i) => i.path.includes('/generated/')))

function addRow() {
  ingredients.value.push({ name: '', quantity: null, unit: '' })
}
function removeRow(index: number) {
  ingredients.value.splice(index, 1)
}

async function onImageChange(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = '' // allow re-selecting the same file later
  if (!files.length) return

  imageError.value = ''
  const slots = MAX_IMAGES - images.value.length
  if (slots <= 0) {
    imageError.value = `You can add up to ${MAX_IMAGES} images.`
    return
  }

  uploading.value = true
  try {
    for (const file of files.slice(0, slots)) {
      const form = new FormData()
      form.append('image', file)
      const res = await $fetch<RecipeImage>('/api/recipes/images', { method: 'POST', body: form })
      images.value.push(res)
    }
    if (files.length > slots) {
      imageError.value = `Only ${MAX_IMAGES} images allowed — extra files were skipped.`
    }
  } catch (err: any) {
    imageError.value = err?.statusMessage || err?.message || 'Image upload failed.'
  } finally {
    uploading.value = false
  }
}

async function generateImage() {
  imageGenError.value = ''
  if (hasGeneratedImage.value) {
    imageGenError.value = 'Only one generated image is allowed per recipe.'
    return
  }
  if (images.value.length >= MAX_IMAGES) {
    imageGenError.value = `You can add up to ${MAX_IMAGES} images.`
    return
  }
  if (!description.value.trim()) {
    imageGenError.value = 'Add a description first.'
    return
  }

  generating.value = true
  try {
    const res = await $fetch<RecipeImage>('/api/recipes/generate-image', {
      method: 'POST',
      body: { title: title.value.trim(), description: description.value.trim() },
    })
    images.value.push(res)
  } catch (err: any) {
    imageGenError.value = err?.statusMessage || err?.message || 'Image generation failed.'
  } finally {
    generating.value = false
  }
}

function removeImage(index: number) {
  images.value.splice(index, 1)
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
    imagePaths: images.value.map((i) => i.path),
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
        <div>
          <h2 class="font-semibold text-slate-900">Images</h2>
          <p class="text-xs text-slate-400">Add up to {{ MAX_IMAGES }} photos of your dish.</p>
        </div>
        <div class="flex gap-2">
          <button
            type="button"
            class="btn-secondary"
            disabled
            title="Available with a Premium subscription"
            @click="generateImage"
          >
            ✨ Generate image
          </button>
          <button
            type="button"
            class="btn-secondary"
            :disabled="uploading || generating || images.length >= MAX_IMAGES"
            @click="imageInput?.click()"
          >
            {{ uploading ? 'Uploading…' : '+ Add image' }}
          </button>
        </div>
      </div>

      <input
        ref="imageInput"
        type="file"
        accept="image/*"
        multiple
        class="hidden"
        @change="onImageChange"
      />

      <p v-if="imageError" class="text-sm text-red-600">{{ imageError }}</p>
      <p v-if="imageGenError" class="text-sm text-red-600">{{ imageGenError }}</p>

      <div v-if="images.length" class="grid grid-cols-3 gap-3">
        <div
          v-for="(img, index) in images"
          :key="img.path"
          class="group relative aspect-square overflow-hidden rounded-lg border border-slate-200"
        >
          <img :src="img.url" alt="Recipe image" class="h-full w-full object-cover" />
          <button
            type="button"
            class="absolute right-1 top-1 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white opacity-0 transition group-hover:opacity-100"
            @click="removeImage(index)"
          >
            ✕
          </button>
        </div>
      </div>
      <p v-else class="text-sm text-slate-400">No images yet.</p>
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
