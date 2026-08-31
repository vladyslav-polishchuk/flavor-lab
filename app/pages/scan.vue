<script setup lang="ts">
interface ScannedItem {
  name: string
  quantity: number | null
  unit: string
}

const { t } = useI18n()
const { canEdit } = useHouse()

const fileInput = ref<HTMLInputElement | null>(null)
const previewUrl = ref('')
const selectedFile = ref<File | null>(null)

const scanning = ref(false)
const confirming = ref(false)
const errorMsg = ref('')
const items = ref<ScannedItem[] | null>(null)
const doneMsg = ref('')

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
  items.value = null
  doneMsg.value = ''
  errorMsg.value = ''
}

async function scan() {
  if (!selectedFile.value) return
  errorMsg.value = ''
  scanning.value = true
  try {
    const form = new FormData()
    form.append('image', selectedFile.value)
    const res = await $fetch<{ items: ScannedItem[] }>('/api/receipts/scan', {
      method: 'POST',
      body: form,
    })
    items.value = res.items.map((i) => ({
      name: i.name,
      quantity: i.quantity ?? 1,
      unit: i.unit ?? '',
    }))
    if (items.value.length === 0) {
      errorMsg.value = t('scan.noProducts')
    }
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('scan.scanFailed')
  } finally {
    scanning.value = false
  }
}

function removeItem(index: number) {
  items.value?.splice(index, 1)
}

async function confirm() {
  if (!items.value?.length) return
  confirming.value = true
  errorMsg.value = ''
  try {
    const res = await $fetch<{ applied: number }>('/api/receipts/confirm', {
      method: 'POST',
      body: {
        items: items.value
          .filter((i) => i.name.trim())
          .map((i) => ({
            name: i.name.trim(),
            quantity: Number(i.quantity) || 1,
            unit: i.unit?.trim() || null,
          })),
      },
    })
    doneMsg.value = t('scan.added', { count: res.applied })
    items.value = null
    previewUrl.value = ''
    selectedFile.value = null
  } catch (err: any) {
    errorMsg.value = err?.statusMessage || err?.message || t('scan.couldNotUpdate')
  } finally {
    confirming.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">{{ t('scan.title') }}</h1>
      <p class="mt-1 text-slate-500">
        {{ t('scan.subtitle') }}
      </p>
    </div>

    <p v-if="!canEdit" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
      {{ t('house.viewerReadonly') }}
    </p>

    <div v-if="canEdit" class="card space-y-4">
      <input
        ref="fileInput"
        type="file"
        accept="image/*"
        capture="environment"
        class="hidden"
        @change="onFileChange"
      />

      <div
        class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-emerald-400"
        @click="fileInput?.click()"
      >
        <template v-if="previewUrl">
          <img :src="previewUrl" alt="Receipt preview" class="max-h-72 rounded-lg" />
          <p class="mt-2 text-sm text-slate-500">{{ t('scan.tapDifferent') }}</p>
        </template>
        <template v-else>
          <div class="text-5xl">📸</div>
          <p class="mt-2 font-medium text-slate-700">{{ t('scan.tapTakeChoose') }}</p>
          <p class="text-xs text-slate-400">{{ t('scan.fileHint') }}</p>
        </template>
      </div>

      <button class="btn-primary w-full" :disabled="!selectedFile || scanning" @click="scan">
        {{ scanning ? t('scan.scanning') : t('scan.scanReceipt') }}
      </button>
    </div>

    <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>
    <p v-if="doneMsg" class="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{{ doneMsg }}</p>

    <div v-if="items && items.length" class="card space-y-3">
      <h2 class="font-semibold text-slate-900">{{ t('scan.reviewTitle') }}</h2>
      <p class="text-sm text-slate-500">{{ t('scan.reviewSubtitle') }}</p>

      <div v-for="(item, index) in items" :key="index" class="flex items-end gap-2">
        <div class="flex-1">
          <label class="label" :for="`n-${index}`">{{ t('common.name') }}</label>
          <input :id="`n-${index}`" v-model="item.name" class="input" />
        </div>
        <div class="w-20">
          <label class="label" :for="`q-${index}`">{{ t('common.qty') }}</label>
          <input :id="`q-${index}`" v-model.number="item.quantity" type="number" step="any" min="0" class="input" />
        </div>
        <div class="w-28">
          <label class="label" :for="`u-${index}`">{{ t('common.unit') }}</label>
          <UnitInput v-model="item.unit" :input-id="`u-${index}`" />
        </div>
        <button type="button" class="btn-danger mb-0.5" @click="removeItem(index)">✕</button>
      </div>

      <button class="btn-primary w-full" :disabled="confirming" @click="confirm">
        {{ confirming ? t('scan.adding') : t('scan.addToPantry') }}
      </button>
    </div>
  </div>
</template>
