<script setup lang="ts">
// A unit picker that suggests common metrics via a native <datalist> while
// still allowing any custom value to be typed in.
const model = defineModel<string>({ default: '' })

const { t } = useI18n()

const props = defineProps<{
  inputId?: string
  placeholder?: string
}>()

// Unique id so multiple instances on one page don't collide.
const listId = useId()

const COMMON_UNITS = [
  'g',
  'kg',
  'ml',
  'l',
  'tsp',
  'tbsp',
  'cup',
  'piece',
  'pack',
  'can',
  'bottle',
  'clove',
  'pinch',
  'slice',
  'dozen',
]
</script>

<template>
  <div>
    <input
      :id="props.inputId"
      v-model="model"
      :list="listId"
      class="input"
      :placeholder="props.placeholder ?? t('unitInput.placeholder')"
      autocomplete="off"
    />
    <datalist :id="listId">
      <option v-for="u in COMMON_UNITS" :key="u" :value="u" />
    </datalist>
  </div>
</template>
