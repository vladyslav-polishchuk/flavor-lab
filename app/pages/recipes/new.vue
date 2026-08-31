<script setup lang="ts">
const { t } = useI18n()
const saving = ref(false)
const errorMsg = ref('')

async function create(payload: any) {
  errorMsg.value = ''
  saving.value = true
  try {
    const { id } = await $fetch('/api/recipes', { method: 'POST', body: payload })
    await navigateTo(`/recipes/${id}`)
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('recipeNew.couldNotSave')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center gap-3">
      <NuxtLink to="/recipes" class="btn-secondary">← {{ t('common.back') }}</NuxtLink>
      <h1 class="text-2xl font-bold text-slate-900">{{ t('recipeNew.title') }}</h1>
    </div>

    <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

    <RecipeForm :saving="saving" :submit-label="t('recipeNew.createRecipe')" @submit="create" />
  </div>
</template>
