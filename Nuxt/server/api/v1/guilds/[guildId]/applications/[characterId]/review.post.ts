import { getAuthenticatedAccount } from '../../../../../../utils/auth'
import { getDatabase } from '../../../../../../db/connection'
import { getCharacterForAccount } from '../../../../../../repositories/gameplayRepository'

interface ReviewBody { approve?: boolean }

export default defineEventHandler(async (event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const guildId = Number(getRouterParam(event, 'guildId'))
  const characterId = Number(getRouterParam(event, 'characterId'))
  const body = await readBody<ReviewBody>(event)
  if (typeof body.approve !== 'boolean') throw createError({ statusCode: 400, statusMessage: '審核狀態無效。' })
  const current = getCharacterForAccount(account.id)
  const db = getDatabase()
  const guild = db.prepare('SELECT owner_character_id, max_members FROM game_guilds WHERE id = ?').get(guildId) as { owner_character_id: number; max_members: number } | undefined
  if (!current || !guild || current.id !== guild.owner_character_id) throw createError({ statusCode: 403, statusMessage: '只有會長能審核入會申請。' })
  const application = db.prepare("SELECT 1 FROM game_guild_applications WHERE guild_id = ? AND character_id = ? AND state = 'pending'").get(guildId, characterId)
  if (!application) throw createError({ statusCode: 404, statusMessage: '找不到待審核申請。' })
  db.transaction(() => {
    if (body.approve) {
      const count = (db.prepare('SELECT COUNT(*) AS count FROM game_guild_members WHERE guild_id = ?').get(guildId) as { count: number }).count
      if (count >= guild.max_members) throw createError({ statusCode: 409, statusMessage: '公會人數已滿。' })
      db.prepare("INSERT INTO game_guild_members (guild_id, character_id, role, joined_at) VALUES (?, ?, 'member', ?)").run(guildId, characterId, Date.now())
    }
    db.prepare('UPDATE game_guild_applications SET state = ? WHERE guild_id = ? AND character_id = ?').run(body.approve ? 'approved' : 'rejected', guildId, characterId)
  })()
  return { data: { reviewed: true, approved: body.approve } }
})
