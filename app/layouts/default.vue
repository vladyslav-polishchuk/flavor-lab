<script setup lang="ts">
const supabase = useSupabaseClient()
const user = useSupabaseUser()
const route = useRoute()
const { t, locale, locales, setLocale } = useI18n()

const nav = computed(() => [
  { to: '/', label: t('nav.dashboard') },
  { to: '/recipes', label: t('nav.recipes') },
  { to: '/prices', label: t('nav.prices') },
  { to: '/pantry', label: t('nav.pantry') },
  { to: '/shopping-list', label: t('nav.shoppingList') },
  { to: '/scan', label: t('nav.scanReceipt') },
  { to: '/house', label: t('nav.household') },
])

const isActive = (to: string) =>
  to === '/' ? route.path === '/' : route.path.startsWith(to)

// House switcher (shared fetch with pages via useHouse composable).
const { houses, activeHouseId } = useHouse()
const switching = ref(false)

async function onSwitchHouse(event: Event) {
  const id = (event.target as HTMLSelectElement).value
  if (!id || id === activeHouseId.value) return
  switching.value = true
  try {
    await $fetch('/api/houses/active', { method: 'POST', body: { houseId: id } })
    reloadNuxtApp({ force: true })
  } catch {
    switching.value = false
  }
}

async function signOut() {
  await supabase.auth.signOut()
  await navigateTo('/login')
}
</script>

<template>
  <div class="min-h-screen">
    <header
      v-if="user"
      class="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur"
    >
      <div class="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <NuxtLink to="/" class="flex items-center gap-2 font-bold text-slate-900">
          <span class="text-xl">🧪</span>
          <span>{{ t('common.appName') }}</span>
        </NuxtLink>

        <nav class="hidden items-center gap-1 sm:flex">
          <NuxtLink
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
            :class="isActive(item.to)
              ? 'bg-emerald-50 text-emerald-700'
              : 'text-slate-600 hover:bg-slate-100'"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-2">
          <select
            v-if="houses.length > 1"
            :value="activeHouseId"
            :aria-label="t('house.switcherLabel')"
            :disabled="switching"
            class="input h-9 w-auto max-w-[10rem] py-0 pr-8 text-sm"
            @change="onSwitchHouse"
          >
            <option v-for="h in houses" :key="h.id" :value="h.id">🏠 {{ h.name }}</option>
          </select>
          <select
            :value="locale"
            :aria-label="t('language.label')"
            class="input h-9 w-auto py-0 pr-8 text-sm"
            @change="setLocale(($event.target as HTMLSelectElement).value as any)"
          >
            <option v-for="l in locales" :key="l.code" :value="l.code">{{ l.name }}</option>
          </select>
          <button class="btn-secondary" @click="signOut">{{ t('common.signOut') }}</button>
        </div>
      </div>

      <nav class="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 sm:hidden">
        <NuxtLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="isActive(item.to)
            ? 'bg-emerald-50 text-emerald-700'
            : 'text-slate-600 hover:bg-slate-100'"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
    </header>

    <main class="mx-auto max-w-5xl px-4 py-8">
      <slot />
    </main>
  </div>
</template>
