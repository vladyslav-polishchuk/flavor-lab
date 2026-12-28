<script setup lang="ts">
import type { NamedIngredient } from '~/composables/useIngredientName'

interface IngredientInput {
  // The house ingredient this line uses; null = a new ingredient, which the
  // server creates from `name` on save.
  ingredientId: string | null
  name: string
  quantity: number | null
  unit: string | null
  // Typical (non-sale) price for `priceQuantity` of `priceUnit` (e.g. 10 per
  // 1 kg). Reused across recipes via the house-scoped ingredient price catalog.
  price: number | null
  priceQuantity: number | null
  priceUnit: string | null
}
// Rows carry a stable client-side uid so drag-reordering keeps input focus and
// values attached to the right row (index keys would break during reorder).
interface IngredientRow extends IngredientInput {
  uid: string
}
interface RecipeImage {
  path: string
  url: string
}
interface RecipePayload {
  title: string
  description: string
  instructions: string
  servings: number | null
  cookingTimeMinutes: number | null
  reheatTimeMinutes: number | null
  videoUrl: string
  ingredients: IngredientInput[]
  images: RecipeImage[]
}

const props = defineProps<{
  initial?: Partial<RecipePayload>
  submitLabel?: string
  saving?: boolean
}>()

const emit = defineEmits<{
  submit: [payload: Omit<RecipePayload, 'images'> & { imagePaths: string[] }]
}>()

const { t } = useI18n()
const { ingredientName, findByName, byIngredientName } = useIngredientName()
const { currency } = useCurrency()

const MAX_IMAGES = 3

let uidCounter = 0
function makeRow(partial?: Partial<IngredientInput>): IngredientRow {
  return {
    uid: `row-${uidCounter++}`,
    ingredientId: partial?.ingredientId ?? null,
    name: partial?.name ?? '',
    quantity: partial?.quantity ?? null,
    unit: partial?.unit ?? '',
    price: partial?.price ?? null,
    priceQuantity: partial?.priceQuantity ?? 1,
    priceUnit: partial?.priceUnit ?? '',
  }
}

const title = ref(props.initial?.title ?? '')
const description = ref(props.initial?.description ?? '')
const instructions = ref(props.initial?.instructions ?? '')
const servings = ref<number | null>(props.initial?.servings ?? null)
const cookingTimeMinutes = ref<number | null>(props.initial?.cookingTimeMinutes ?? null)
const reheatTimeMinutes = ref<number | null>(props.initial?.reheatTimeMinutes ?? null)
const videoUrl = ref(props.initial?.videoUrl ?? '')
const ingredients = ref<IngredientRow[]>(
  props.initial?.ingredients?.length
    ? props.initial.ingredients.map((i) => makeRow(i))
    : [makeRow()],
)

// House-scoped ingredient catalog. A row is linked to the catalog ingredient
// whose name it shows (in any language), so the recipe saves that
// ingredient's id instead of leaving the server to match names; the same
// entry auto-fills the price, so a price set once ("eggs = 10") is reused
// across recipes.
interface CatalogIngredient extends NamedIngredient {
  id: string
  price: number | null
  priceQuantity: number | null
  priceUnit: string | null
}
const { data: catalog } = useFetch<CatalogIngredient[]>('/api/ingredients', { default: () => [] })
const catalogById = computed(() => new Map((catalog.value ?? []).map((c) => [c.id, c])))
// The autocomplete list on the name inputs, in the current language.
const catalogOptions = computed(() =>
  [...(catalog.value ?? [])]
    .sort(byIngredientName)
    .map((c) => ({ id: c.id, label: ingredientName(c) })),
)

// Link a row to the catalog ingredient named as typed (in any language, case
// ignored), or unlink it when the text names none: a new ingredient.
function linkIngredient(row: IngredientRow) {
  row.ingredientId = findByName(catalog.value ?? [], row.name)?.id ?? null
}

// Fill a row's price (value + reference quantity + unit) from its linked
// ingredient when no price has been entered yet.
function autofillPrice(row: IngredientRow) {
  if (row.price !== null && row.price !== undefined) return
  const entry = row.ingredientId ? catalogById.value.get(row.ingredientId) : undefined
  if (!entry || entry.price === null || entry.price === undefined) return
  row.price = entry.price
  row.priceQuantity = entry.priceQuantity && entry.priceQuantity > 0 ? entry.priceQuantity : 1
  row.priceUnit = entry.priceUnit ?? ''
}

function onNameInput(row: IngredientRow) {
  linkIngredient(row)
  autofillPrice(row)
}

// Once the catalog loads, link rows typed before it arrived. Rows that came
// linked (an edited recipe's lines) keep their ingredient.
watch(catalog, () => {
  for (const row of ingredients.value) {
    if (!row.ingredientId) linkIngredient(row)
    autofillPrice(row)
  }
})

const images = ref<RecipeImage[]>(
  props.initial?.images ? props.initial.images.map((i) => ({ ...i })) : [],
)
const imageInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const imageError = ref('')

function addRow() {
  ingredients.value.push(makeRow())
}
function removeRow(index: number) {
  ingredients.value.splice(index, 1)
}

// --- Drag & drop reordering (native HTML5) --------------------------------
const dragIndex = ref<number | null>(null)

function onDragStart(index: number) {
  dragIndex.value = index
}
function onDrop(index: number) {
  const from = dragIndex.value
  dragIndex.value = null
  if (from === null || from === index) return
  const list = ingredients.value
  const [moved] = list.splice(from, 1)
  list.splice(index, 0, moved)
}
function onDragEnd() {
  dragIndex.value = null
}

async function onImageChange(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = '' // allow re-selecting the same file later
  if (!files.length) return

  imageError.value = ''
  const slots = MAX_IMAGES - images.value.length
  if (slots <= 0) {
    imageError.value = t('recipeForm.maxImages', { max: MAX_IMAGES })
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
      imageError.value = t('recipeForm.extraSkipped', { max: MAX_IMAGES })
    }
  } catch (err: any) {
    imageError.value = err?.statusMessage || err?.message || t('recipeForm.uploadFailed')
  } finally {
    uploading.value = false
  }
}

function removeImage(index: number) {
  images.value.splice(index, 1)
}

function onSubmit() {
  const parsedServings =
    servings.value !== null && Number(servings.value) > 0 ? Number(servings.value) : null
  const parsedCookingTime =
    cookingTimeMinutes.value !== null && Number(cookingTimeMinutes.value) > 0
      ? Number(cookingTimeMinutes.value)
      : null
  const parsedReheatTime =
    reheatTimeMinutes.value !== null && Number(reheatTimeMinutes.value) > 0
      ? Number(reheatTimeMinutes.value)
      : null

  emit('submit', {
    title: title.value.trim(),
    description: description.value.trim(),
    instructions: instructions.value.trim(),
    servings: parsedServings,
    cookingTimeMinutes: parsedCookingTime,
    reheatTimeMinutes: parsedReheatTime,
    videoUrl: videoUrl.value.trim(),
    ingredients: ingredients.value
      .filter((i) => i.name.trim().length > 0)
      .map((i) => {
        const price =
          i.price === null || i.price === undefined || Number.isNaN(i.price)
            ? null
            : Number(i.price)
        return {
          ingredientId: i.ingredientId,
          name: i.name.trim(),
          quantity: i.quantity === null || Number.isNaN(i.quantity) ? null : Number(i.quantity),
          unit: i.unit?.trim() ? i.unit.trim() : null,
          price,
          // Only meaningful when a price is set; default the reference to 1.
          priceQuantity:
            price === null
              ? null
              : i.priceQuantity && i.priceQuantity > 0
                ? Number(i.priceQuantity)
                : 1,
          priceUnit: price === null ? null : i.priceUnit?.trim() ? i.priceUnit.trim() : null,
        }
      }),
    imagePaths: images.value.map((i) => i.path),
  })
}
</script>

<template>
  <form class="space-y-6" @submit.prevent="onSubmit">
    <div class="card space-y-4">
      <div>
        <label class="label" for="title">{{ t('recipeForm.titleLabel') }}</label>
        <input
          id="title"
          v-model="title"
          required
          class="input"
          :placeholder="t('recipeForm.titlePlaceholder')"
        />
      </div>
      <div>
        <label class="label" for="description">{{ t('recipeForm.descriptionLabel') }}</label>
        <input
          id="description"
          v-model="description"
          class="input"
          :placeholder="t('recipeForm.descriptionPlaceholder')"
        />
      </div>
      <div class="w-40">
        <label class="label" for="servings">{{ t('recipeForm.servingsLabel') }}</label>
        <input
          id="servings"
          v-model.number="servings"
          type="number"
          min="1"
          step="1"
          class="input"
          :placeholder="t('recipeForm.servingsPlaceholder')"
        />
        <p class="mt-1 text-xs text-slate-400">{{ t('recipeForm.servingsHint') }}</p>
      </div>
      <div class="w-40">
        <label class="label" for="cookingTime">{{ t('recipeForm.cookingTimeLabel') }}</label>
        <input
          id="cookingTime"
          v-model.number="cookingTimeMinutes"
          type="number"
          min="1"
          step="1"
          class="input"
          :placeholder="t('recipeForm.cookingTimePlaceholder')"
        />
        <p class="mt-1 text-xs text-slate-400">{{ t('recipeForm.cookingTimeHint') }}</p>
      </div>
      <div>
        <label class="label" for="reheatTime">{{ t('recipeForm.warmUpTimeLabel') }}</label>
        <input
          id="reheatTime"
          v-model.number="reheatTimeMinutes"
          type="number"
          min="1"
          step="1"
          class="input w-40"
          :placeholder="t('recipeForm.warmUpTimePlaceholder')"
        />
        <p class="mt-1 text-xs text-slate-400">{{ t('recipeForm.warmUpTimeHint') }}</p>
      </div>
      <div>
        <label class="label" for="instructions">{{ t('recipeForm.instructionsLabel') }}</label>
        <textarea
          id="instructions"
          v-model="instructions"
          rows="5"
          class="input"
          :placeholder="t('recipeForm.instructionsPlaceholder')"
        />
      </div>
      <div>
        <label class="label" for="videoUrl">{{ t('recipeForm.videoLabel') }}</label>
        <input
          id="videoUrl"
          v-model="videoUrl"
          type="url"
          maxlength="500"
          class="input"
          :placeholder="t('recipeForm.videoPlaceholder')"
        />
        <p class="mt-1 text-xs text-slate-400">{{ t('recipeForm.videoHint') }}</p>
      </div>
    </div>

    <div class="card space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="font-semibold text-slate-900">{{ t('recipeForm.imagesTitle') }}</h2>
          <p class="text-xs text-slate-400">
            {{ t('recipeForm.imagesSubtitle', { max: MAX_IMAGES }) }}
          </p>
        </div>
        <div class="flex gap-2">
          <button
            type="button"
            class="btn-secondary"
            :disabled="uploading || images.length >= MAX_IMAGES"
            @click="imageInput?.click()"
          >
            {{ uploading ? t('recipeForm.uploading') : t('recipeForm.addImage') }}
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
      <p v-else class="text-sm text-slate-400">{{ t('recipeForm.noImages') }}</p>
    </div>

    <div class="card space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="font-semibold text-slate-900">{{ t('recipeForm.ingredientsTitle') }}</h2>
          <p class="text-xs text-slate-400">{{ t('recipeForm.dragReorder') }}</p>
        </div>
        <button type="button" class="btn-secondary" @click="addRow">
          {{ t('recipeForm.addRow') }}
        </button>
      </div>

      <datalist id="recipe-ingredient-names">
        <option v-for="option in catalogOptions" :key="option.id" :value="option.label" />
      </datalist>

      <div
        v-for="(row, index) in ingredients"
        :key="row.uid"
        class="flex items-end gap-2 rounded-lg transition"
        :class="dragIndex === index ? 'opacity-40' : ''"
        @dragover.prevent
        @drop="onDrop(index)"
      >
        <button
          type="button"
          class="mb-0.5 cursor-move select-none rounded px-1.5 py-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          :title="t('recipeForm.dragHandle')"
          draggable="true"
          @dragstart="onDragStart(index)"
          @dragend="onDragEnd"
        >
          ⠿
        </button>
        <div class="flex-1">
          <label class="label" :for="`ing-name-${index}`">{{ t('common.name') }}</label>
          <input
            :id="`ing-name-${index}`"
            v-model="row.name"
            class="input"
            list="recipe-ingredient-names"
            autocomplete="off"
            :placeholder="t('recipeForm.namePlaceholder')"
            @input="onNameInput(row)"
          />
        </div>
        <div class="w-20">
          <label class="label" :for="`ing-qty-${index}`">{{ t('common.qty') }}</label>
          <input
            :id="`ing-qty-${index}`"
            v-model.number="row.quantity"
            type="number"
            step="any"
            min="0"
            class="input"
          />
        </div>
        <div class="w-28">
          <label class="label" :for="`ing-unit-${index}`">{{ t('common.unit') }}</label>
          <UnitInput
            v-model="row.unit"
            :input-id="`ing-unit-${index}`"
            :placeholder="t('recipeForm.unitPlaceholder')"
          />
        </div>
        <div class="w-20">
          <label class="label" :for="`ing-price-${index}`">
            {{ t('recipeForm.priceLabel', { currency }) }}
          </label>
          <input
            :id="`ing-price-${index}`"
            v-model.number="row.price"
            type="number"
            step="any"
            min="0"
            class="input"
            :placeholder="t('recipeForm.pricePlaceholder')"
          />
        </div>
        <span class="mb-2.5 self-end text-xs text-slate-400">{{ t('recipeForm.pricePer') }}</span>
        <div class="w-16">
          <label class="label" :for="`ing-price-qty-${index}`">{{ t('common.qty') }}</label>
          <input
            :id="`ing-price-qty-${index}`"
            v-model.number="row.priceQuantity"
            type="number"
            step="any"
            min="0"
            class="input"
          />
        </div>
        <div class="w-24">
          <label class="label" :for="`ing-price-unit-${index}`">{{ t('common.unit') }}</label>
          <UnitInput
            v-model="row.priceUnit"
            :input-id="`ing-price-unit-${index}`"
            :placeholder="t('recipeForm.unitPlaceholder')"
          />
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
        {{ saving ? t('common.saving') : (submitLabel ?? t('recipeForm.saveRecipe')) }}
      </button>
    </div>
  </form>
</template>
