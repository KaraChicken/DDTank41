import { getAuthenticatedAccount } from '../../../../utils/auth'
import { getDatabase } from '../../../../db/connection'
import { getCharacterForAccount } from '../../../../repositories/gameplayRepository'

export default defineEventHandler((event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const guildId = Number(getRouterParam(event, 'guildId'))
  const character = getCharacterForAccount(account.id)
  if (!Number.isSafeInteger(guildId) || guildId <= 0) throw createError({ statusCode: 400, statusMessage: '公會編號無效。' })
  if (!character) throw createError({ statusCode: 404, statusMessage: '找不到遊戲角色。' })
  if (character.guild_id) throw createError({ statusCode: 409, statusMessage: '你已經加入公會。' })
  const db = getDatabase()
  const guild = db.prepare('SELECT id, max_members, open_apply FROM game_guilds WHERE id = ?').get(guildId) as { id: number; max_members: number; open_apply: number } | undefined
  if (!guild) throw createError({ statusCode: 404, statusMessage: '找不到公會。' })
  const memberCount = (db.prepare('SELECT COUNT(*) AS count FROM game_guild_members WHERE guild_id = ?').get(guildId) as { count: number }).count
  if (memberCount >= guild.max_members) throw createError({ statusCode: 409, statusMessage: '公會人數已滿。' })
  if (guild.open_apply) {
    db.prepare("INSERT INTO game_guild_members (guild_id, character_id, role, joined_at) VALUES (?, ?, 'member', ?)").run(guildId, character.id, Date.now())
    return { data: { state: 'joined' } }
  }
  db.prepare(`INSERT INTO game_guild_applications (guild_id, character_id, state, created_at) VALUES (?, ?, 'pending', ?)
    ON CONFLICT(guild_id, character_id) DO UPDATE SET state = 'pending', created_at = excluded.created_at`).run(guildId, character.id, Date.now())
  return { data: { state: 'pending' } }
})
