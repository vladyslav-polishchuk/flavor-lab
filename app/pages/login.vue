<script setup lang="ts">
const { t } = useI18n()
const supabase = useSupabaseClient()
const user = useSupabaseUser()

const email = ref('')
const loading = ref(false)
const googleLoading = ref(false)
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
    errorMsg.value = err instanceof Error ? err.message : t('common.somethingWrong')
  } finally {
    loading.value = false
  }
}

async function signInWithGoogle() {
  errorMsg.value = ''
  googleLoading.value = true
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/confirm`,
      },
    })
    if (error) throw error
    // On success the browser is redirected to Google, so no further UI update
    // is needed here.
  } catch (err: unknown) {
    errorMsg.value = err instanceof Error ? err.message : t('common.somethingWrong')
    googleLoading.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center">
    <div class="mb-8 text-center">
      <div class="text-5xl">🧪</div>
      <h1 class="mt-3 text-3xl font-bold text-slate-900">{{ t('common.appName') }}</h1>
      <p class="mt-2 text-slate-500">
        {{ t('login.tagline') }}
      </p>
    </div>

    <div class="card">
      <div v-if="sent" class="text-center">
        <div class="text-4xl">📬</div>
        <h2 class="mt-2 text-lg font-semibold">{{ t('login.checkInbox') }}</h2>
        <p class="mt-1 text-sm text-slate-500">
          {{ t('login.sentLinkTo') }}
          <span class="font-medium text-slate-700">{{ email }}</span>.
        </p>
      </div>

      <template v-else>
        <button
          type="button"
          class="btn-secondary w-full"
          :disabled="googleLoading || loading"
          @click="signInWithGoogle"
        >
          <svg class="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.15-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
            />
            <path
              fill="#FBBC05"
              d="M5.85 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.67-2.84Z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.67 2.84C6.71 7.3 9.14 5.38 12 5.38Z"
            />
          </svg>
          {{ googleLoading ? t('login.redirecting') : t('login.continueGoogle') }}
        </button>

        <div class="my-4 flex items-center gap-3">
          <div class="h-px flex-1 bg-slate-200" />
          <span class="text-xs uppercase tracking-wide text-slate-400">{{ t('login.or') }}</span>
          <div class="h-px flex-1 bg-slate-200" />
        </div>

        <form class="space-y-4" @submit.prevent="sendMagicLink">
          <div>
            <label class="label" for="email">{{ t('login.emailLabel') }}</label>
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

          <button type="submit" class="btn-primary w-full" :disabled="loading || googleLoading">
            {{ loading ? t('login.sending') : t('login.sendMagicLink') }}
          </button>

          <p class="text-center text-xs text-slate-400">
            {{ t('login.noPassword') }}
          </p>
        </form>
      </template>
    </div>
  </div>
</template>
