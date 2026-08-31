import { applyStock } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { confirmReceiptSchema } from '../../utils/schemas'

export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const { items } = confirmReceiptSchema.parse(await readBody(event))

  await applyStock(event, house.id, items)

  return { applied: items.length }
})
