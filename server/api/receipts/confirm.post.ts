import { applyStock, requireUser } from '../../utils/db'
import { confirmReceiptSchema } from '../../utils/schemas'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { items } = confirmReceiptSchema.parse(await readBody(event))

  await applyStock(event, user.id, items)

  return { applied: items.length }
})
