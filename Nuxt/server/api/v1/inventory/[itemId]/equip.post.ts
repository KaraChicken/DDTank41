import { readObjectBody } from '../../../../utils/requestBody'
import { getAuthenticatedAccount } from '../../../../utils/auth'
import { getDatabase } from '../../../../db/connection'
import { requireCharacterId } from '../../../../repositories/gameplayRepository'

interface EquipBody { equipped?: boolean }

interface InventoryItemRow {
  id: number
  template_id: number
  category_id: number
  bag_type: number
  place: number
  is_equipped: number
  is_used: number
  valid_days: number
  begin_at: number
}

interface ItemTemplateRow {
  template_id: number
  category_id: number
  can_equip: number
  need_level: number
  is_ring: number
}

function findFirstEmptyEquipSlot(
  db: ReturnType<typeof getDatabase>,
  characterId: number,
  slots: readonly number[],
): number | null {
  const placeholders = slots.map(() => '?').join(', ')
  const occupied = new Set((db.prepare(`SELECT place FROM game_inventory_items
    WHERE character_id = ? AND bag_type = 0 AND place IN (${placeholders})`)
    .all(characterId, ...slots) as Array<{ place: number }>).map(row => row.place))
  return slots.find(slot => !occupied.has(slot)) ?? null
}

function resolveEquipSlot(categoryId: number, db: ReturnType<typeof getDatabase>, characterId: number): number | null {
  if (categoryId === 8 || categoryId === 28) {
    return findFirstEmptyEquipSlot(db, characterId, [7, 8])
  }
  if (categoryId === 9 || categoryId === 29) {
    return findFirstEmptyEquipSlot(db, characterId, [9, 10])
  }
  if (categoryId >= 1 && categoryId <= 7) return categoryId - 1
  if (categoryId >= 13 && categoryId <= 17) return categoryId - 2
  if (categoryId === 18) return 17
  if (categoryId === 27) return 6
  if (categoryId === 40) return 17
  return null
}

function findEmptyBagSlot(db: ReturnType<typeof getDatabase>, characterId: number): number | null {
  const occupied = new Set((db.prepare(`SELECT place FROM game_inventory_items
    WHERE character_id = ? AND bag_type = 0 AND place BETWEEN 31 AND 126`)
    .all(characterId) as Array<{ place: number }>).map(row => row.place))
  for (let place = 31; place <= 126; place++) {
    if (!occupied.has(place)) return place
  }
  return null
}

export default defineEventHandler(async (event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })

  const itemId = Number(getRouterParam(event, 'itemId'))
  if (!Number.isSafeInteger(itemId) || itemId <= 0) {
    throw createError({ statusCode: 400, statusMessage: '道具編號無效。' })
  }

  const body = await readObjectBody<EquipBody>(event, '裝備資料格式無效。')
  if (typeof body.equipped !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: '裝備狀態無效。' })
  }

  const db = getDatabase()
  const characterId = requireCharacterId(account.id)
  const now = Date.now()

  const changeEquipment = db.transaction(() => {
    const character = db.prepare('SELECT grade FROM game_characters WHERE id = ?')
      .get(characterId) as { grade: number } | undefined
    if (!character) throw createError({ statusCode: 404, statusMessage: '找不到遊戲角色。' })

    const item = db.prepare(`SELECT id, template_id, category_id, bag_type, place,
      is_equipped, is_used, valid_days, begin_at
      FROM game_inventory_items WHERE id = ? AND character_id = ?`)
      .get(itemId, characterId) as InventoryItemRow | undefined
    if (!item) throw createError({ statusCode: 404, statusMessage: '找不到這件道具。' })

    if (!body.equipped) {
      if (!item.is_equipped) return { itemId, equipped: false }
      if (item.place < 0 || item.place >= 31 || item.bag_type !== 0) {
        throw createError({ statusCode: 409, statusMessage: '道具裝備位置資料不一致，請先修復背包資料。' })
      }
      const emptyPlace = findEmptyBagSlot(db, characterId)
      if (emptyPlace === null) throw createError({ statusCode: 409, statusMessage: '背包沒有空位，無法卸下裝備。' })
      db.prepare('UPDATE game_inventory_items SET place = ?, is_equipped = 0 WHERE id = ? AND character_id = ?')
        .run(emptyPlace, itemId, characterId)
      return { itemId, equipped: false }
    }

    if (item.is_equipped && item.place >= 0 && item.place < 31) {
      return { itemId, equipped: true }
    }
    if (item.bag_type !== 0 || item.place < 31 || item.place > 126) {
      throw createError({ statusCode: 409, statusMessage: '只有裝備背包中的道具可以穿戴。' })
    }

    const template = db.prepare(`SELECT template_id, category_id, can_equip, need_level, is_ring
      FROM game_item_templates WHERE template_id = ?`)
      .get(item.template_id) as ItemTemplateRow | undefined
    if (!template) {
      throw createError({ statusCode: 409, statusMessage: '尚未匯入此道具的模板資料，暫時不能裝備。' })
    }
    if (template.category_id !== item.category_id) {
      throw createError({ statusCode: 409, statusMessage: '道具分類與模板資料不一致。' })
    }
    if (!template.can_equip) {
      throw createError({ statusCode: 409, statusMessage: '此道具不能裝備。' })
    }
    if (character.grade < template.need_level) {
      throw createError({ statusCode: 409, statusMessage: '角色等級不足，無法裝備此道具。' })
    }
    if (item.valid_days > 0 && item.is_used && item.begin_at + item.valid_days * 24 * 60 * 60 * 1000 <= now) {
      throw createError({ statusCode: 409, statusMessage: '此道具已超過有效期限。' })
    }

    const targetPlace = resolveEquipSlot(template.category_id, db, characterId)
    if (targetPlace === null) {
      throw createError({ statusCode: 409, statusMessage: '此道具類型沒有可用的裝備欄位，或尚未支援此類型。' })
    }

    const displaced = db.prepare(`SELECT id FROM game_inventory_items
      WHERE character_id = ? AND bag_type = 0 AND place = ? AND id <> ?`)
      .get(characterId, targetPlace, itemId) as { id: number } | undefined

    if (displaced) {
      db.prepare('UPDATE game_inventory_items SET place = ?, is_equipped = 0 WHERE id = ? AND character_id = ?')
        .run(item.place, displaced.id, characterId)
    }

    db.prepare(`UPDATE game_inventory_items
      SET place = ?, is_equipped = 1, is_bound = 1,
          is_used = 1, begin_at = CASE WHEN valid_days > 0 AND is_used = 0 THEN ? ELSE begin_at END
      WHERE id = ? AND character_id = ?`)
      .run(targetPlace, now, itemId, characterId)

    return { itemId, equipped: true, place: targetPlace, displacedItemId: displaced?.id ?? null }
  })

  try {
    return { data: changeEquipment.immediate() }
  } catch (error) {
    if ((error as { code?: string }).code?.startsWith('SQLITE_CONSTRAINT')) {
      throw createError({ statusCode: 409, statusMessage: '背包狀態已變更，請重新整理後再試。' })
    }
    throw error
  }
})
