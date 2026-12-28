<script setup lang="ts">
import { MAX_PORTIONS, PORTION_MEALS, type MealPortions } from '#shared/utils/mealPortions'

interface HouseSummary {
  id: string
  name: string
  role: 'owner' | 'viewer'
  isOwnHouse: boolean
  memberCount: number
  isActive: boolean
}
interface Member {
  userId: string
  email: string | null
  role: 'owner' | 'viewer'
  isMe: boolean
}
interface Invite {
  id: string
  role: 'owner' | 'viewer'
  url: string
  expiresAt: string
  expired: boolean
}
interface HouseDetail {
  id: string
  name: string
  currency: string
  mealPortions: MealPortions
  isOwnHouse: boolean
  myRole: 'owner' | 'viewer'
  members: Member[]
  invites: Invite[]
}

const { t } = useI18n()
const { currencies } = useCurrency()

const { data: housesData, refresh: refreshHouses } = await useFetch('/api/houses', {
  default: () => ({ houses: [] as HouseSummary[], activeHouseId: '' }),
})

const activeId = computed(() => housesData.value.activeHouseId)

const { data: detail, refresh: refreshDetail } = await useFetch<HouseDetail>(
  () => `/api/houses/${activeId.value}`,
  { watch: [activeId], immediate: true },
)

const isOwner = computed(() => detail.value?.myRole === 'owner')

// Which action is running, e.g. `revoke:<invite id>`, so only its button spins.
const busyAction = ref('')
const busy = computed(() => busyAction.value !== '')
useProgressWhile(busy)
const errorMsg = ref('')

function fail(err: any, fallback: string) {
  errorMsg.value = err?.statusMessage || err?.data?.statusMessage || err?.message || fallback
}

async function switchHouse(id: string) {
  if (id === activeId.value) return
  busyAction.value = `switch:${id}`
  try {
    await $fetch('/api/houses/active', { method: 'POST', body: { houseId: id } })
    // Full reload so every page re-scopes to the newly active house.
    reloadNuxtApp({ force: true })
  } catch (err: any) {
    fail(err, t('common.somethingWrong'))
    busyAction.value = ''
  }
}

// --- Create house ---------------------------------------------------------
const newHouseName = ref('')
async function createHouse() {
  const name = newHouseName.value.trim()
  if (!name) return
  errorMsg.value = ''
  busyAction.value = 'create'
  try {
    await $fetch('/api/houses', { method: 'POST', body: { name } })
    reloadNuxtApp({ force: true })
  } catch (err: any) {
    fail(err, t('house.couldNotCreate'))
    busyAction.value = ''
  }
}

// --- Rename ---------------------------------------------------------------
const renaming = ref(false)
const renameValue = ref('')
function startRename() {
  renameValue.value = detail.value?.name ?? ''
  renaming.value = true
}
async function saveRename() {
  const name = renameValue.value.trim()
  if (!name) return
  errorMsg.value = ''
  busyAction.value = 'rename'
  try {
    await $fetch(`/api/houses/${activeId.value}`, { method: 'PATCH', body: { name } })
    renaming.value = false
    await Promise.all([refreshHouses(), refreshDetail()])
  } catch (err: any) {
    fail(err, t('common.somethingWrong'))
  } finally {
    busyAction.value = ''
  }
}

// --- Currency -------------------------------------------------------------
async function changeCurrency(currency: string) {
  if (currency === detail.value?.currency) return
  errorMsg.value = ''
  busyAction.value = 'currency'
  try {
    await $fetch(`/api/houses/${activeId.value}`, { method: 'PATCH', body: { currency } })
    // Reload so every page (recipe costs, price labels) re-scopes to the new
    // currency via the shared useHouse fetch.
    reloadNuxtApp({ force: true })
  } catch (err: any) {
    fail(err, t('common.somethingWrong'))
    busyAction.value = ''
  }
}

// --- Who eats when ---------------------------------------------------------
// Defaults for new meal-plan dishes, e.g. weekday lunch alone, dinner for two.
const { refresh: refreshHouseSummary } = useHouse()
const DAY_KINDS = ['weekday', 'weekend'] as const
const savedPortions = ref(false)

async function changePortions(
  kind: (typeof DAY_KINDS)[number],
  meal: (typeof PORTION_MEALS)[number],
  raw: string,
) {
  const current = detail.value?.mealPortions
  const value = Math.round(Number(raw))
  if (
    !current ||
    !Number.isFinite(value) ||
    value < 1 ||
    value > MAX_PORTIONS ||
    current[kind][meal] === value
  )
    return
  const mealPortions: MealPortions = {
    weekday: { ...current.weekday },
    weekend: { ...current.weekend },
  }
  mealPortions[kind][meal] = value
  errorMsg.value = ''
  savedPortions.value = false
  try {
    await $fetch(`/api/houses/${activeId.value}`, { method: 'PATCH', body: { mealPortions } })
    await Promise.all([refreshDetail(), refreshHouseSummary()])
    savedPortions.value = true
  } catch (err: any) {
    fail(err, t('common.somethingWrong'))
  }
}

// --- Invites --------------------------------------------------------------
const inviteRole = ref<'owner' | 'viewer'>('viewer')
const copiedId = ref('')
async function createInvite() {
  errorMsg.value = ''
  busyAction.value = 'invite'
  try {
    await $fetch(`/api/houses/${activeId.value}/invites`, {
      method: 'POST',
      body: { role: inviteRole.value },
    })
    await refreshDetail()
  } catch (err: any) {
    fail(err, t('house.couldNotInvite'))
  } finally {
    busyAction.value = ''
  }
}
async function copyInvite(invite: Invite) {
  try {
    await navigator.clipboard.writeText(invite.url)
    copiedId.value = invite.id
    setTimeout(() => {
      if (copiedId.value === invite.id) copiedId.value = ''
    }, 2000)
  } catch {
    // Clipboard may be unavailable (e.g. insecure context); ignore silently.
  }
}
async function revokeInvite(invite: Invite) {
  errorMsg.value = ''
  busyAction.value = `revoke:${invite.id}`
  try {
    await $fetch(`/api/houses/${activeId.value}/invites/${invite.id}`, { method: 'DELETE' })
    await refreshDetail()
  } catch (err: any) {
    fail(err, t('common.somethingWrong'))
  } finally {
    busyAction.value = ''
  }
}

// --- Members --------------------------------------------------------------
async function changeRole(member: Member, role: 'owner' | 'viewer') {
  if (member.role === role) return
  errorMsg.value = ''
  busyAction.value = `role:${member.userId}`
  try {
    await $fetch(`/api/houses/${activeId.value}/members/${member.userId}`, {
      method: 'PATCH',
      body: { role },
    })
    await Promise.all([refreshDetail(), refreshHouses()])
  } catch (err: any) {
    fail(err, t('common.somethingWrong'))
  } finally {
    busyAction.value = ''
  }
}
async function removeMember(member: Member) {
  const msg = member.isMe ? t('house.confirmLeave') : t('house.confirmRemove')
  if (!confirm(msg)) return
  errorMsg.value = ''
  busyAction.value = `remove:${member.userId}`
  try {
    await $fetch(`/api/houses/${activeId.value}/members/${member.userId}`, { method: 'DELETE' })
    if (member.isMe) {
      reloadNuxtApp({ force: true, path: '/' })
      return
    }
    await Promise.all([refreshDetail(), refreshHouses()])
  } catch (err: any) {
    fail(err, t('common.somethingWrong'))
  } finally {
    busyAction.value = ''
  }
}

function roleLabel(role: 'owner' | 'viewer') {
  return role === 'owner' ? t('house.roleOwner') : t('house.roleViewer')
}
</script>

<template>
  <div class="space-y-8">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">{{ t('house.title') }}</h1>
      <p class="mt-1 text-slate-500">{{ t('house.subtitle') }}</p>
    </div>

    <p v-if="errorMsg" class="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600">
      {{ errorMsg }}
    </p>

    <section class="card space-y-4">
      <h2 class="font-semibold text-slate-900">{{ t('house.yourHouses') }}</h2>
      <ul class="divide-y divide-slate-100">
        <li
          v-for="h in housesData.houses"
          :key="h.id"
          class="flex items-center justify-between gap-3 py-3"
        >
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="truncate font-medium text-slate-900">{{ h.name }}</span>
              <span
                v-if="h.isActive"
                class="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"
              >
                {{ t('house.active') }}
              </span>
            </div>
            <p class="text-xs text-slate-400">
              {{ roleLabel(h.role) }} · {{ t('house.membersCount', { count: h.memberCount }) }}
            </p>
          </div>
          <button
            v-if="!h.isActive"
            class="btn-secondary"
            :disabled="busy"
            :aria-busy="busyAction === `switch:${h.id}`"
            @click="switchHouse(h.id)"
          >
            {{ t('house.switch') }}
          </button>
        </li>
      </ul>

      <form
        class="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row"
        @submit.prevent="createHouse"
      >
        <input
          v-model="newHouseName"
          class="input flex-1"
          :placeholder="t('house.newHousePlaceholder')"
          maxlength="100"
        />
        <button
          type="submit"
          class="btn-secondary"
          :disabled="busy || !newHouseName.trim()"
          :aria-busy="busyAction === 'create'"
        >
          {{ t('house.createHouse') }}
        </button>
      </form>
    </section>

    <section v-if="detail" class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <template v-if="renaming">
            <input v-model="renameValue" class="input w-56" maxlength="100" />
            <button
              class="btn-primary"
              :disabled="busy || !renameValue.trim()"
              :aria-busy="busyAction === 'rename'"
              @click="saveRename"
            >
              {{ busyAction === 'rename' ? t('common.saving') : t('house.save') }}
            </button>
            <button class="btn-secondary" @click="renaming = false">
              {{ t('common.cancel') }}
            </button>
          </template>
          <template v-else>
            <h2 class="text-xl font-bold text-slate-900">{{ detail.name }}</h2>
            <button v-if="isOwner" class="btn-secondary" @click="startRename">
              {{ t('house.rename') }}
            </button>
          </template>
        </div>
        <span
          class="rounded-full px-3 py-1 text-sm font-medium"
          :class="isOwner ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'"
        >
          {{ t('house.youAre', { role: roleLabel(detail.myRole) }) }}
        </span>
      </div>

      <p v-if="!isOwner" class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
        {{ t('house.viewerNotice') }}
      </p>

      <div v-if="isOwner" class="card space-y-3">
        <div>
          <h3 class="font-semibold text-slate-900">{{ t('house.currencyTitle') }}</h3>
          <p class="text-sm text-slate-500">{{ t('house.currencySubtitle') }}</p>
        </div>
        <div class="sm:w-64">
          <label class="label" for="house-currency">{{ t('house.currencyLabel') }}</label>
          <select
            id="house-currency"
            class="input"
            :value="detail.currency"
            :disabled="busy"
            @change="changeCurrency(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="c in currencies" :key="c.code" :value="c.code">
              {{ c.symbol }} {{ c.code }} — {{ c.label }}
            </option>
          </select>
        </div>
      </div>

      <div v-if="isOwner" class="card space-y-3">
        <div>
          <h3 class="font-semibold text-slate-900">{{ t('house.portionsTitle') }}</h3>
          <p class="text-sm text-slate-500">{{ t('house.portionsSubtitle') }}</p>
        </div>
        <table class="text-sm">
          <thead>
            <tr class="text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
              <th class="py-1 pr-6 font-semibold" />
              <th v-for="kind in DAY_KINDS" :key="kind" class="px-2 py-1 font-semibold">
                {{ t(`house.${kind}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="meal in PORTION_MEALS" :key="meal">
              <td class="py-1 pr-6 text-slate-700">{{ t(`mealPlan.meals.${meal}`) }}</td>
              <td v-for="kind in DAY_KINDS" :key="kind" class="px-2 py-1">
                <label class="flex items-center gap-1.5">
                  <span aria-hidden="true">👤</span>
                  <input
                    type="number"
                    class="input w-20 py-1"
                    min="1"
                    :max="MAX_PORTIONS"
                    :value="detail.mealPortions[kind][meal]"
                    :aria-label="`${t(`mealPlan.meals.${meal}`)} · ${t(`house.${kind}`)}`"
                    @change="changePortions(kind, meal, ($event.target as HTMLInputElement).value)"
                  />
                </label>
              </td>
            </tr>
          </tbody>
        </table>
        <p class="text-xs text-slate-500">
          {{ t('house.portionsHint') }}
          <span v-if="savedPortions" class="text-emerald-700"
            >✓ {{ t('house.portionsSaved') }}</span
          >
        </p>
      </div>

      <div v-if="isOwner" class="card space-y-4">
        <div>
          <h3 class="font-semibold text-slate-900">{{ t('house.inviteTitle') }}</h3>
          <p class="text-sm text-slate-500">{{ t('house.inviteSubtitle') }}</p>
        </div>

        <div class="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div class="sm:w-56">
            <label class="label" for="invite-role">{{ t('house.inviteAs') }}</label>
            <select id="invite-role" v-model="inviteRole" class="input">
              <option value="viewer">{{ t('house.roleViewer') }}</option>
              <option value="owner">{{ t('house.roleOwner') }}</option>
            </select>
          </div>
          <button
            class="btn-primary"
            :disabled="busy"
            :aria-busy="busyAction === 'invite'"
            @click="createInvite"
          >
            {{ t('house.generateLink') }}
          </button>
        </div>

        <ul v-if="detail.invites.length" class="space-y-2">
          <li
            v-for="inv in detail.invites"
            :key="inv.id"
            class="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span
                  class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
                >
                  {{ roleLabel(inv.role) }}
                </span>
                <span v-if="inv.expired" class="text-xs font-medium text-red-500">{{
                  t('house.expired')
                }}</span>
              </div>
              <p class="mt-1 truncate font-mono text-xs text-slate-400">{{ inv.url }}</p>
            </div>
            <div class="flex shrink-0 gap-2">
              <button class="btn-secondary" @click="copyInvite(inv)">
                {{ copiedId === inv.id ? t('house.copied') : t('house.copy') }}
              </button>
              <button
                class="btn-danger"
                :disabled="busy"
                :aria-busy="busyAction === `revoke:${inv.id}`"
                @click="revokeInvite(inv)"
              >
                {{ t('house.revoke') }}
              </button>
            </div>
          </li>
        </ul>
        <p v-else class="text-sm text-slate-400">{{ t('house.noInvites') }}</p>
      </div>

      <div class="card space-y-3">
        <h3 class="font-semibold text-slate-900">{{ t('house.membersTitle') }}</h3>
        <ul class="divide-y divide-slate-100">
          <li
            v-for="m in detail.members"
            :key="m.userId"
            class="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <div class="min-w-0">
              <span class="truncate text-slate-800">{{ m.email || t('house.unknownUser') }}</span>
              <span v-if="m.isMe" class="ml-1 text-xs text-slate-400">({{ t('house.you') }})</span>
            </div>
            <div class="flex items-center gap-2">
              <template v-if="isOwner">
                <select
                  class="input h-9 w-auto py-0 pr-8 text-sm"
                  :value="m.role"
                  :disabled="busy"
                  @change="
                    changeRole(m, ($event.target as HTMLSelectElement).value as 'owner' | 'viewer')
                  "
                >
                  <option value="viewer">{{ t('house.roleViewer') }}</option>
                  <option value="owner">{{ t('house.roleOwner') }}</option>
                </select>
                <button
                  class="btn-danger"
                  :disabled="busy"
                  :aria-busy="busyAction === `remove:${m.userId}`"
                  @click="removeMember(m)"
                >
                  {{ m.isMe ? t('house.leave') : t('common.delete') }}
                </button>
              </template>
              <template v-else>
                <span class="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-600">
                  {{ roleLabel(m.role) }}
                </span>
                <button
                  v-if="m.isMe"
                  class="btn-danger"
                  :disabled="busy"
                  :aria-busy="busyAction === `remove:${m.userId}`"
                  @click="removeMember(m)"
                >
                  {{ t('house.leave') }}
                </button>
              </template>
            </div>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>
