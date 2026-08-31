<script setup lang="ts">
const supabase = useSupabaseClient()
const user = useSupabaseUser()

const email = ref('')
const loading = ref(false)
const sent = ref(false)
const errorMsg = ref('')

// If already authenticated, don't sit on the login screen.
watchEffect(() => {
  if (user.value) navigateTo('/')
})

async function sendMagicLink() {
  errorMsg.value = ''
  loading.value = true
  try {
    const { error } = await supabase.auth.signInWithOtp({
      email: email.value,
      options: {
        emailRedirectTo: `${window.location.origin}/confirm`,
      },
    })
    if (error) throw error
    sent.value = true
  } catch (err: unknown) {
    errorMsg.value = err instanceof Error ? err.message : 'Something went wrong.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center">
    <div class="mb-8 text-center">
      <div class="text-5xl">🧪</div>
      <h1 class="mt-3 text-3xl font-bold text-slate-900">Flavor Lab</h1>
      <p class="mt-2 text-slate-500">
        Your recipes, pantry and smart shopping list.
      </p>
    </div>

    <div class="card">
      <div v-if="sent" class="text-center">
        <div class="text-4xl">📬</div>
        <h2 class="mt-2 text-lg font-semibold">Check your inbox</h2>
        <p class="mt-1 text-sm text-slate-500">
          We sent a magic sign-in link to
          <span class="font-medium text-slate-700">{{ email }}</span>.
        </p>
      </div>

      <form v-else class="space-y-4" @submit.prevent="sendMagicLink">
        <div>
          <label class="label" for="email">Email address</label>
          <input
            id="email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="you@example.com"
            class="input"
          />
        </div>

        <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

        <button type="submit" class="btn-primary w-full" :disabled="loading">
          {{ loading ? 'Sending…' : 'Send magic link' }}
        </button>

        <p class="text-center text-xs text-slate-400">
          No password needed. We'll email you a one-time sign-in link.
        </p>
      </form>
    </div>
  </div>
</template>
