<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const user = useSupabaseUser()
const token = route.params.token as string

// Cookie used to resume an invite after signing in (the login flow lands back
// on `/`, then we forward to this page). Matches logic in confirm.vue.
const pendingInvite = useCookie<string | null>('flavor-lab-pending-invite', {
  path: '/',
  sameSite: 'lax',
  maxAge: 60 * 60,
})

interface Preview {
  houseName: string
  role: 'owner' | 'viewer'
  valid: boolean
}

const { data: preview, error: previewError } = await useFetch<Preview>(`/api/invites/${token}`)

const joining = ref(false)
const errorMsg = ref('')

function roleLabel(role: 'owner' | 'viewer') {
  return role === 'owner' ? t('house.roleOwner') : t('house.roleViewer')
}

function goSignIn() {
  // Remember which invite to resume once authenticated.
  pendingInvite.value = token
  navigateTo('/login')
}

async function accept() {
  errorMsg.value = ''
  joining.value = true
  try {
    await $fetch('/api/invites/accept', { method: 'POST', body: { token } })
    pendingInvite.value = null
    // Full reload so the whole app picks up the newly active house.
    reloadNuxtApp({ force: true, path: '/' })
  } catch (err: any) {
    errorMsg.value =
      err?.statusMessage || err?.data?.statusMessage || err?.message || t('invite.couldNotJoin')
    joining.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center">
    <div class="card space-y-5 text-center">
      <div class="text-5xl">🏠</div>

      <template v-if="previewError">
        <h1 class="text-xl font-bold text-slate-900">{{ t('invite.invalidTitle') }}</h1>
        <p class="text-slate-500">{{ t('invite.invalidBody') }}</p>
        <NuxtLink to="/" class="btn-secondary inline-block">{{ t('common.back') }}</NuxtLink>
      </template>

      <template v-else-if="preview && !preview.valid">
        <h1 class="text-xl font-bold text-slate-900">{{ t('invite.expiredTitle') }}</h1>
        <p class="text-slate-500">{{ t('invite.expiredBody') }}</p>
        <NuxtLink to="/" class="btn-secondary inline-block">{{ t('common.back') }}</NuxtLink>
      </template>

      <template v-else-if="preview">
        <h1 class="text-xl font-bold text-slate-900">
          {{ t('invite.title', { house: preview.houseName }) }}
        </h1>
        <p class="text-slate-500">
          {{ t('invite.body', { role: roleLabel(preview.role) }) }}
        </p>

        <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>

        <div v-if="user" class="flex flex-col gap-2">
          <button class="btn-primary" :disabled="joining" @click="accept">
            {{ joining ? t('invite.joining') : t('invite.join', { house: preview.houseName }) }}
          </button>
          <NuxtLink to="/" class="btn-secondary">{{ t('common.cancel') }}</NuxtLink>
        </div>
        <div v-else class="flex flex-col gap-2">
          <p class="text-sm text-slate-500">{{ t('invite.signInFirst') }}</p>
          <button class="btn-primary" @click="goSignIn">{{ t('invite.signInToJoin') }}</button>
        </div>
      </template>
    </div>
  </div>
</template>
