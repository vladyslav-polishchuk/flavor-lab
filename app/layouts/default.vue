<script setup lang="ts">
const supabase = useSupabaseClient()
const user = useSupabaseUser()
const route = useRoute()

const nav = [
  { to: '/', label: 'Dashboard' },
  { to: '/recipes', label: 'Recipes' },
  { to: '/pantry', label: 'Pantry' },
  { to: '/shopping-list', label: 'Shopping list' },
  { to: '/scan', label: 'Scan receipt' },
]

const isActive = (to: string) =>
  to === '/' ? route.path === '/' : route.path.startsWith(to)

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
          <span>Flavor Lab</span>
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

        <button class="btn-secondary" @click="signOut">Sign out</button>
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
