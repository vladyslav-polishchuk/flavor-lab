<script setup lang="ts">
const supabase = useSupabaseClient()
const user = useSupabaseUser()
const route = useRoute()
const router = useRouter()
const { t, locale, locales, setLocale } = useI18n()

const nav = computed(() => [
  { to: '/', label: t('nav.dashboard') },
  { to: '/recipes', label: t('nav.recipes') },
  { to: '/meal-plan', label: t('nav.mealPlan') },
  { to: '/pantry', label: t('nav.pantry') },
  { to: '/shopping-list', label: t('nav.shoppingList') },
])

// `route` only changes once the next page has loaded its code and data, so the
// tapped item is tracked from the click on to light it up straight away.
const pendingPath = ref<string | null>(null)
onBeforeUnmount(
  router.beforeEach((to) => {
    pendingPath.value = to.path
  }),
)
onBeforeUnmount(
  router.afterEach((_to, _from, failure) => {
    if (failure) pendingPath.value = null
  }),
)
watch(
  () => route.path,
  () => (pendingPath.value = null),
)
const targetPath = computed(() => pendingPath.value ?? route.path)
const navigating = computed(() => targetPath.value !== route.path)

const isActive = (to: string) =>
  to === '/' ? targetPath.value === '/' : targetPath.value.startsWith(to)
const isLoading = (to: string) => navigating.value && isActive(to)

const { houses, activeHouseId } = useHouse()
const switching = ref(false)
useProgressWhile(switching)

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

const menuOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)

// OAuth providers (e.g. Google) populate user_metadata with the person's
// name and avatar. Email + password users won't have these, so fall back to email.
const metadata = computed<Record<string, any>>(() => user.value?.user_metadata ?? {})

const displayName = computed(() => {
  const m = metadata.value
  const composed = [m.given_name, m.family_name].filter(Boolean).join(' ').trim()
  return m.full_name || m.name || composed || user.value?.email || ''
})

const avatarUrl = computed<string | null>(
  () => metadata.value.avatar_url || metadata.value.picture || null,
)

const userInitial = computed(() =>
  (displayName.value || user.value?.email || '?').charAt(0).toUpperCase(),
)

function onDocumentClick(event: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(event.target as Node)) {
    menuOpen.value = false
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') menuOpen.value = false
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
})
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
            :class="[
              isActive(item.to)
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-600 hover:bg-slate-100',
              { 'animate-pulse': isLoading(item.to) },
            ]"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>

        <div ref="menuRef" class="relative">
          <button
            type="button"
            :aria-label="t('account.menuLabel')"
            :aria-expanded="menuOpen"
            class="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
            @click="menuOpen = !menuOpen"
          >
            <img
              v-if="avatarUrl"
              :src="avatarUrl"
              :alt="displayName"
              referrerpolicy="no-referrer"
              class="h-full w-full object-cover"
            />
            <span v-else>{{ userInitial }}</span>
          </button>

          <div
            v-if="menuOpen"
            class="absolute right-0 z-20 mt-2 w-64 origin-top-right rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
          >
            <div class="flex items-center gap-3 border-b border-slate-100 px-3 py-2">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-600 text-sm font-semibold text-white"
              >
                <img
                  v-if="avatarUrl"
                  :src="avatarUrl"
                  :alt="displayName"
                  referrerpolicy="no-referrer"
                  class="h-full w-full object-cover"
                />
                <span v-else>{{ userInitial }}</span>
              </div>
              <div class="min-w-0">
                <p
                  v-if="displayName && displayName !== user?.email"
                  class="truncate text-sm font-medium text-slate-900"
                >
                  {{ displayName }}
                </p>
                <p v-else class="text-xs text-slate-400">{{ t('account.signedInAs') }}</p>
                <p class="truncate text-sm text-slate-500">{{ user?.email }}</p>
              </div>
            </div>

            <div v-if="houses.length > 1" class="px-3 py-2">
              <label class="label" for="menu-house">{{ t('house.switcherLabel') }}</label>
              <select
                id="menu-house"
                :value="activeHouseId"
                :disabled="switching"
                class="input h-9 w-full py-0 text-sm"
                @change="onSwitchHouse"
              >
                <option v-for="h in houses" :key="h.id" :value="h.id">🏠 {{ h.name }}</option>
              </select>
            </div>

            <div class="px-3 py-2">
              <label class="label" for="menu-language">{{ t('language.label') }}</label>
              <select
                id="menu-language"
                :value="locale"
                class="input h-9 w-full py-0 text-sm"
                @change="setLocale(($event.target as HTMLSelectElement).value as any)"
              >
                <option v-for="l in locales" :key="l.code" :value="l.code">{{ l.name }}</option>
              </select>
            </div>

            <div class="border-t border-slate-100 pt-1">
              <NuxtLink
                to="/house"
                class="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                @click="menuOpen = false"
              >
                {{ t('nav.household') }}
              </NuxtLink>
              <button
                type="button"
                class="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-red-700 hover:bg-red-50"
                @click="signOut"
              >
                {{ t('common.signOut') }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <nav class="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 sm:hidden">
        <NuxtLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="[
            isActive(item.to)
              ? 'bg-emerald-50 text-emerald-700'
              : 'text-slate-600 hover:bg-slate-100',
            { 'animate-pulse': isLoading(item.to) },
          ]"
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
