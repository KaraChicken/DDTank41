import { getAuthenticatedAccount } from '../../../../utils/auth'
import { getDatabase } from '../../../../db/connection'

export default defineEventHandler((event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })

  const guildId = Number(getRouterParam(event, 'guildId'))
  if (!Number.isSafeInteger(guildId) || guildId <= 0) {
    throw createError({ statusCode: 400, statusMessage: '公會編號無效。' })
  }

  const db = getDatabase()
  try {
    const joinGuild = db.transaction(() => {
      const character = db.prepare('SELECT id FROM game_characters WHERE account_id = ?')
        .get(account.id) as { id: number } | undefined
      if (!character) throw createError({ statusCode: 404, statusMessage: '找不到遊戲角色。' })

      const membership = db.prepare('SELECT 1 FROM game_guild_members WHERE character_id = ?')
        .get(character.id)
      if (membership) throw createError({ statusCode: 409, statusMessage: '你已經加入公會。' })

      const guild = db.prepare('SELECT id, max_members, open_apply FROM game_guilds WHERE id = ?')
        .get(guildId) as { id: number; max_members: number; open_apply: number } | undefined
      if (!guild) throw createError({ statusCode: 404, statusMessage: '找不到公會。' })

      const memberCount = (db.prepare('SELECT COUNT(*) AS count FROM game_guild_members WHERE guild_id = ?')
        .get(guildId) as { count: number }).count
      if (memberCount >= guild.max_members) {
        throw createError({ statusCode: 409, statusMessage: '公會人數已滿。' })
      }

      if (guild.open_apply) {
        db.prepare("INSERT INTO game_guild_members (guild_id, character_id, role, joined_at) VALUES (?, ?, 'member', ?)")
          .run(guildId, character.id, Date.now())
        db.prepare('DELETE FROM game_guild_applications WHERE guild_id = ? AND character_id = ?')
          .run(guildId, character.id)
        return { state: 'joined' as const }
      }

      db.prepare(`INSERT INTO game_guild_applications (guild_id, character_id, state, created_at)
        VALUES (?, ?, 'pending', ?)
        ON CONFLICT(guild_id, character_id) DO UPDATE SET state = 'pending', created_at = excluded.created_at`)
        .run(guildId, character.id, Date.now())
      return { state: 'pending' as const }
    })

    return { data: joinGuild.immediate() }
  } catch (error) {
    if ((error as { code?: string }).code?.startsWith('SQLITE_CONSTRAINT')) {
      throw createError({ statusCode: 409, statusMessage: '角色狀態已變更，請重新整理後再試。' })
    }
    throw error
  }
})
