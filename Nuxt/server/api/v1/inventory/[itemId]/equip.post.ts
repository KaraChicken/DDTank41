import { getAuthenticatedAccount } from '../../../../utils/auth'
import { getDatabase } from '../../../../db/connection'
import { requireCharacterId } from '../../../../repositories/gameplayRepository'

interface EquipBody { equipped?: boolean }

export default defineEventHandler(async (event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const itemId = Number(getRouterParam(event, 'itemId'))
  if (!Number.isSafeInteger(itemId) || itemId <= 0) throw createError({ statusCode: 400, statusMessage: '道具編號無效。' })
  const body = await readBody<EquipBody>(event)
  if (typeof body.equipped !== 'boolean') throw createError({ statusCode: 400, statusMessage: '裝備狀態無效。' })
  const db = getDatabase()
  const characterId = requireCharacterId(account.id)
  const item = db.prepare('SELECT id, slot_id FROM game_inventory_items WHERE id = ? AND character_id = ?').get(itemId, characterId) as { id: number; slot_id: number } | undefined
  if (!item) throw createError({ statusCode: 404, statusMessage: '找不到這件道具。' })
  db.transaction(() => {
    if (body.equipped) {
      db.prepare('UPDATE game_inventory_items SET is_equipped = 0 WHERE character_id = ? AND slot_id = ?').run(characterId, item.slot_id)
    }
    db.prepare('UPDATE game_inventory_items SET is_equipped = ? WHERE id = ? AND character_id = ?').run(Number(body.equipped), itemId, characterId)
  })()
  return { data: { itemId, equipped: body.equipped } }
})
