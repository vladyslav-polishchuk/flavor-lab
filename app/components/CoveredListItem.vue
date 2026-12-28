<script setup lang="ts">
// One shopping-list item that needs nothing bought because the pantry covers
// it: either running low (amber: enough for the recipes, little left after) or
// comfortably at home (grey). Owners can still move it to the items to buy:
// "buy" adds one pack (or the shortfall), "I'm out" first zeroes the pantry
// stock for when it turns out to be stale.
defineProps<{
  name: string
  /** "need 4 g · have 0.5 kg" */
  detail: string
  /** Label of the buy button, e.g. "+ 500 ml". */
  buyLabel: string
  tone: 'low' | 'home'
  canEdit: boolean
  busy: boolean
}>()

const emit = defineEmits<{ buy: []; out: [] }>()

const { t } = useI18n()

const pressed = ref<'buy' | 'out'>('buy')
function press(action: 'buy' | 'out') {
  pressed.value = action
  if (action === 'buy') emit('buy')
  else emit('out')
}
</script>

<template>
  <li class="flex items-center gap-2 py-2.5 pl-4 pr-2">
    <div class="min-w-0 flex-1">
      <p
        class="break-words font-medium leading-snug"
        :class="tone === 'low' ? 'text-slate-800' : 'text-slate-500'"
      >
        {{ name }}
      </p>
      <p
        v-if="detail"
        class="mt-0.5 text-xs"
        :class="tone === 'low' ? 'text-amber-700' : 'text-slate-400'"
      >
        {{ detail }}
      </p>
    </div>
    <template v-if="canEdit">
      <button
        type="button"
        class="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-50"
        :title="t('shoppingList.outOfItHint')"
        :aria-label="`${t('shoppingList.outOfIt')}: ${name}`"
        :disabled="busy"
        :aria-busy="busy && pressed === 'out'"
        @click="press('out')"
      >
        {{ t('shoppingList.outOfIt') }}
      </button>
      <button
        type="button"
        class="btn-secondary shrink-0 px-3 py-1.5"
        :class="tone === 'low' ? 'text-amber-800 ring-amber-300 hover:bg-amber-50' : ''"
        :aria-label="`${t('shoppingList.addToList')}: ${name} ${buyLabel}`"
        :disabled="busy"
        :aria-busy="busy && pressed === 'buy'"
        @click="press('buy')"
      >
        {{ buyLabel }}
      </button>
    </template>
  </li>
</template>
