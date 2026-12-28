export interface HouseSummary {
  id: string
  name: string
  role: 'owner' | 'viewer'
  isOwnHouse: boolean
  memberCount: number
  isActive: boolean
}

/**
 * Shared view of the user's houses and their role in the active one. Uses a
 * fixed useFetch key so the layout switcher and any page that needs to gate
 * write actions all share a single request/cache.
 */
export function useHouse() {
  const user = useSupabaseUser()

  const { data, refresh } = useFetch('/api/houses', {
    key: 'houses-summary',
    default: () => ({
      houses: [] as HouseSummary[],
      activeHouseId: '',
      activeCurrency: 'USD',
      activeMealPortions: DEFAULT_MEAL_PORTIONS as MealPortions,
    }),
    immediate: !!user.value,
    watch: [user],
  })

  const houses = computed<HouseSummary[]>(() => data.value?.houses ?? [])
  const activeHouseId = computed(() => data.value?.activeHouseId ?? '')
  const currency = computed(() => data.value?.activeCurrency ?? 'USD')
  // Who usually eats which meal (house defaults for new meal-plan dishes).
  const mealPortions = computed<MealPortions>(
    () => data.value?.activeMealPortions ?? DEFAULT_MEAL_PORTIONS,
  )
  const activeRole = computed<'owner' | 'viewer'>(
    () => houses.value.find((h) => h.isActive)?.role ?? 'owner',
  )
  // Owners can create/edit/delete; viewers are read-only.
  const canEdit = computed(() => activeRole.value === 'owner')

  return { houses, activeHouseId, currency, mealPortions, activeRole, canEdit, refresh }
}
