import { getClient, requireUser } from '../../utils/db'
import { getActiveHouse } from '../../utils/house'

// List every house the current user belongs to, with their role, the member
// count and which one is currently active.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const client = await getClient(event)
  const active = await getActiveHouse(event)

  // My membership rows (my role in each house I belong to).
  const { data: mine, error: mineErr } = await client
    .from('house_members')
    .select('role, houses(id, name, created_by, created_at)')
    .eq('user_id', user.id)
  if (mineErr) throw createError({ statusCode: 500, statusMessage: mineErr.message })

  // All member rows visible to me (RLS returns co-members of my houses), used
  // purely to compute per-house member counts.
  const { data: allMembers, error: countErr } = await client
    .from('house_members')
    .select('house_id')
  if (countErr) throw createError({ statusCode: 500, statusMessage: countErr.message })

  const counts = new Map<string, number>()
  for (const row of allMembers ?? []) {
    counts.set(row.house_id, (counts.get(row.house_id) ?? 0) + 1)
  }

  const houses = (mine ?? [])
    .map((row: any) => ({
      id: row.houses?.id as string,
      name: row.houses?.name as string,
      role: row.role as 'owner' | 'viewer',
      isOwnHouse: row.houses?.created_by === user.id,
      memberCount: counts.get(row.houses?.id) ?? 1,
      createdAt: row.houses?.created_at as string,
      isActive: row.houses?.id === active.id,
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  return {
    houses,
    activeHouseId: active.id,
    activeCurrency: active.currency,
    activeMealPortions: active.mealPortions,
  }
})
