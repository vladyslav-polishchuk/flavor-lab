import { getClient } from '../../utils/db'
import { requireOwnerHouse } from '../../utils/house'
import { fillMissingTranslations } from '../../utils/translations'

// Translate the active house's ingredients that are missing a language (owner
// only). Ingredients are translated when created; this catches up on any that
// weren't (made before translations existed, or the AI was unavailable). The
// Stock page calls it when it sees an untranslated name.
export default defineEventHandler(async (event) => {
  const house = await requireOwnerHouse(event)
  const client = await getClient(event)
  return { translated: await fillMissingTranslations(client, house.id) }
})
