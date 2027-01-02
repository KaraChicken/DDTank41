import { readObjectBody } from '../../../utils/requestBody'
import { getAuthenticatedAccount } from '../../../utils/auth'
import { getDatabase } from '../../../db/connection'
import { requireCharacterId } from '../../../repositories/gameplayRepository'

interface UnchainBody { fromSlot?: number }

export default defineEventHandler(async (event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })

  const body = await readObjectBody<UnchainBody>(event, '卸下裝備資料格式無效。')
  if (!Number.isSafeInteger(body.fromSlot) || body.fromSlot! < 0 || body.fromSlot! >= 31) {
    throw createError({ statusCode: 400, statusMessage: '裝備欄位無效。' })
  }

  const db = getDatabase()
  const characterId = requireCharacterId(account.id)
  const fromSlot = body.fromSlot!
  const move = db.transaction(() => {
    const item = db.prepare(`
      SELECT id FROM game_inventory_items
      WHERE character_id = ? AND bag_type = 0 AND place = ?
    `).get(characterId, fromSlot) as { id: number } | undefined

    if (!item) return { moved: false, reason: 'empty-slot' as const }

    const occupied = new Set((db.prepare(`
      SELECT place FROM game_inventory_items
      WHERE character_id = ? AND bag_type = 0 AND place BETWEEN 31 AND 126
    `).all(characterId) as Array<{ place: number }>).map(row => row.place))
    let toSlot = 31
    while (toSlot <= 126 && occupied.has(toSlot)) toSlot++
    if (toSlot > 126) {
      throw createError({ statusCode: 409, statusMessage: '背包沒有空位，無法卸下裝備。' })
    }

    db.prepare(`
      UPDATE game_inventory_items
      SET place = ?, is_equipped = 0
      WHERE id = ? AND character_id = ?
    `).run(toSlot, item.id, characterId)
    return { moved: true, itemId: item.id, fromSlot, toSlot }
  })

  return { data: move.immediate() }
})
