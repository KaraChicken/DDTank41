import { getAuthenticatedAccount } from '../../utils/auth'
import { getCharacterForAccount } from '../../repositories/gameplayRepository'
import { listEnabledGameServers } from '../../repositories/gameServerRepository'

export default defineEventHandler((event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const character = getCharacterForAccount(account.id)
  if (!character) throw createError({ statusCode: 404, statusMessage: '找不到遊戲角色。' })
  return { data: { account, character, servers: listEnabledGameServers() } }
})
