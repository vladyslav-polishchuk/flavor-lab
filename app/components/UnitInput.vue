<script setup lang="ts">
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
