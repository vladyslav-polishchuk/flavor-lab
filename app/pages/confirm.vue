<script setup lang="ts">
// The Supabase module completes the auth exchange automatically; once a user
// session appears we forward to the dashboard.
const { t } = useI18n()
const user = useSupabaseUser()

// If the user arrived from an invite link before signing in, resume it.
const pendingInvite = useCookie<string | null>('flavor-lab-pending-invite', { path: '/' })

watchEffect(() => {
  if (!user.value) return
  if (pendingInvite.value) {
    const token = pendingInvite.value
    pendingInvite.value = null
    void navigateTo(`/invite/${token}`)
  } else {
    void navigateTo('/')
  }
})
</script>

<template>
  <div class="flex min-h-[70vh] flex-col items-center justify-center text-center">
    <div class="animate-pulse text-5xl">🧪</div>
    <p class="mt-4 text-slate-500">{{ t('confirm.signingIn') }}</p>
  </div>
</template>
