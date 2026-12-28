import { getAuthenticatedAccount } from '../utils/auth'
import { listGuildMembers } from '../repositories/gameplayRepository'
import { createLegacyGuildMemberXml, createLegacyResultXml } from '../utils/gameFeatureXml'

export default defineEventHandler((event) => {
  if (!getAuthenticatedAccount(event)) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const query = getQuery(event)
  const page = Math.max(1, Number(query.page) || 1)
  const size = Math.min(1000, Math.max(1, Number(query.size) || 100))
  const guildId = Number(query.consortiaID)
  const userId = Number(query.userID)
  if (!Number.isSafeInteger(guildId) || guildId <= 0) {
    setHeader(event, 'content-type', 'text/plain; charset=utf-8')
    return createLegacyResultXml({ total: 0, value: true, message: 'Success!', currentDate: new Date().toISOString().replace('T', ' ').slice(0, 19) })
  }
  let members = listGuildMembers(guildId) as Array<Record<string, unknown>>
  if (Number.isSafeInteger(userId) && userId > 0) members = members.filter(member => member.id === userId)
  const total = members.length
  const items = members.slice((page - 1) * size, page * size).map(createLegacyGuildMemberXml)
  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  return createLegacyResultXml({ total, value: true, message: 'Success!', currentDate: new Date().toISOString().replace('T', ' ').slice(0, 19) }, items)
})
