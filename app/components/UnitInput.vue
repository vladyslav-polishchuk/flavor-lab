<script setup lang="ts">
// A unit picker restricted to the fixed, canonical unit list. Free-typed values
// are not allowed; users can only choose from the translatable options (or the
// blank "no unit" option).
defineProps<{
  inputId?: string
  placeholder?: string
}>()

const model = defineModel<string>({ default: '' })

const { t } = useI18n()
const { unitOptions } = useUnits()
</script>

<template>
  <select :id="inputId" v-model="model" class="input">
    <option value="">{{ placeholder ?? t('unitInput.placeholder') }}</option>
    <option v-for="u in unitOptions" :key="u.code" :value="u.code">{{ u.label }}</option>
  </select>
</template>
