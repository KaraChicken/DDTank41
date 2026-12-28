import { getAuthenticatedAccount } from '../../utils/auth'
import { listGuilds } from '../../repositories/gameplayRepository'

export default defineEventHandler((event) => {
  if (!getAuthenticatedAccount(event)) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const search = String(getQuery(event).search ?? '').trim().slice(0, 64)
  return { data: { guilds: listGuilds(search) } }
})
