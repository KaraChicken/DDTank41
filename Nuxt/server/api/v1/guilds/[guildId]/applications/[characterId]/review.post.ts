import { readObjectBody } from '../../../../../../utils/requestBody'
import { getAuthenticatedAccount } from '../../../../../../utils/auth'
import { getDatabase } from '../../../../../../db/connection'

interface ReviewBody { approve?: boolean }

export default defineEventHandler(async (event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })

  const guildId = Number(getRouterParam(event, 'guildId'))
  const characterId = Number(getRouterParam(event, 'characterId'))
  if (!Number.isSafeInteger(guildId) || guildId <= 0
    || !Number.isSafeInteger(characterId) || characterId <= 0) {
    throw createError({ statusCode: 400, statusMessage: '公會或角色編號無效。' })
  }

  const body = await readObjectBody<ReviewBody>(event, '審核資料格式無效。')
  if (typeof body.approve !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: '審核狀態無效。' })
  }

  const db = getDatabase()
  try {
    const reviewApplication = db.transaction(() => {
      const current = db.prepare('SELECT id FROM game_characters WHERE account_id = ?')
        .get(account.id) as { id: number } | undefined
      const guild = db.prepare('SELECT owner_character_id, max_members FROM game_guilds WHERE id = ?')
        .get(guildId) as { owner_character_id: number; max_members: number } | undefined
      if (!current || !guild || current.id !== guild.owner_character_id) {
        throw createError({ statusCode: 403, statusMessage: '只有會長能審核入會申請。' })
      }

      const application = db.prepare(`SELECT 1 FROM game_guild_applications
        WHERE guild_id = ? AND character_id = ? AND state = 'pending'`)
        .get(guildId, characterId)
      if (!application) throw createError({ statusCode: 404, statusMessage: '找不到待審核申請。' })

      if (body.approve) {
        const existingMembership = db.prepare('SELECT 1 FROM game_guild_members WHERE character_id = ?')
          .get(characterId)
        if (existingMembership) {
          db.prepare("UPDATE game_guild_applications SET state = 'rejected' WHERE guild_id = ? AND character_id = ?")
            .run(guildId, characterId)
          return { reviewed: true, approved: false, reason: 'already_member' as const }
        }

        const count = (db.prepare('SELECT COUNT(*) AS count FROM game_guild_members WHERE guild_id = ?')
          .get(guildId) as { count: number }).count
        if (count >= guild.max_members) {
          throw createError({ statusCode: 409, statusMessage: '公會人數已滿。' })
        }

        db.prepare("INSERT INTO game_guild_members (guild_id, character_id, role, joined_at) VALUES (?, ?, 'member', ?)")
          .run(guildId, characterId, Date.now())
      }

      db.prepare('UPDATE game_guild_applications SET state = ? WHERE guild_id = ? AND character_id = ?')
        .run(body.approve ? 'approved' : 'rejected', guildId, characterId)
      return { reviewed: true, approved: body.approve }
    })

    return { data: reviewApplication.immediate() }
  } catch (error) {
    if ((error as { code?: string }).code?.startsWith('SQLITE_CONSTRAINT')) {
      throw createError({ statusCode: 409, statusMessage: '申請人的角色狀態已變更，請重新整理後再試。' })
    }
    throw error
  }
})
