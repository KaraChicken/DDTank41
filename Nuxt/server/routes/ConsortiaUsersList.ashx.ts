import { getAuthenticatedAccount } from '../utils/auth'
import { listGuildMembers } from '../repositories/gameplayRepository'
import { createLegacyGuildMemberXml, createLegacyResultXml } from '../utils/gameFeatureXml'

function parsePositiveInteger(value: unknown, fallback: number, field: string, maximum: number): number {
  if (value === undefined) return fallback
  const parsed = typeof value === 'string' && /^\\d+$/.test(value) ? Number(value) : Number.NaN
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw createError({ statusCode: 400, statusMessage: `${field}參數無效。` })
  }
  return parsed
}

export default defineEventHandler((event) => {
  if (!getAuthenticatedAccount(event)) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const query = getQuery(event)
  const page = parsePositiveInteger(query.page, 1, '頁碼', 1_000_000)
  const size = Math.min(1000, parsePositiveInteger(query.size, 100, '每頁筆數', Number.MAX_SAFE_INTEGER))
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
