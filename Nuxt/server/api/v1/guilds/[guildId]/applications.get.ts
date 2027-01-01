import { getAuthenticatedAccount } from '../../../../utils/auth'
import { getDatabase } from '../../../../db/connection'
import { getCharacterForAccount } from '../../../../repositories/gameplayRepository'

export default defineEventHandler((event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const guildId = Number(getRouterParam(event, 'guildId'))
  if (!Number.isSafeInteger(guildId) || guildId <= 0) throw createError({ statusCode: 400, statusMessage: '公會編號無效。' })
  const character = getCharacterForAccount(account.id)
  const guild = getDatabase().prepare('SELECT owner_character_id FROM game_guilds WHERE id = ?').get(guildId) as { owner_character_id: number } | undefined
  if (!character || !guild || guild.owner_character_id !== character.id) throw createError({ statusCode: 403, statusMessage: '只有會長能檢視入會申請。' })
  const applications = getDatabase().prepare(`SELECT a.character_id, a.created_at, c.nickname, c.grade, c.gp
    FROM game_guild_applications a JOIN game_characters c ON c.id = a.character_id
    WHERE a.guild_id = ? AND a.state = 'pending' ORDER BY a.created_at`).all(guildId)
  return { data: { applications } }
})
