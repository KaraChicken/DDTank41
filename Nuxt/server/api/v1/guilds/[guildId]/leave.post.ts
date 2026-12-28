import { getAuthenticatedAccount } from '../../../../utils/auth'
import { getDatabase } from '../../../../db/connection'
import { getCharacterForAccount } from '../../../../repositories/gameplayRepository'

export default defineEventHandler((event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const guildId = Number(getRouterParam(event, 'guildId'))
  const character = getCharacterForAccount(account.id)
  if (!character || character.guild_id !== guildId) throw createError({ statusCode: 404, statusMessage: '你不是該公會成員。' })
  if (character.guild_role === 'chairman') throw createError({ statusCode: 409, statusMessage: '會長須先移交會長職位或解散公會。' })
  getDatabase().prepare('DELETE FROM game_guild_members WHERE guild_id = ? AND character_id = ?').run(guildId, character.id)
  return { data: { left: true } }
})
