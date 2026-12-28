import { getAuthenticatedAccount } from '../../../../utils/auth'
import { getGuild, listGuildMembers } from '../../../../repositories/gameplayRepository'

export default defineEventHandler((event) => {
  if (!getAuthenticatedAccount(event)) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const guildId = Number(getRouterParam(event, 'guildId'))
  if (!Number.isSafeInteger(guildId) || guildId <= 0) throw createError({ statusCode: 400, statusMessage: '公會編號無效。' })
  const guild = getGuild(guildId)
  if (!guild) throw createError({ statusCode: 404, statusMessage: '找不到公會。' })
  return { data: { guild, members: listGuildMembers(guildId) } }
})
