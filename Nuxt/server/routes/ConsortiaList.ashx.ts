import { deflateSync } from 'node:zlib'
import { getAuthenticatedAccount } from '../utils/auth'
import { listGuildPage } from '../repositories/gameplayRepository'
import { createLegacyGuildXml, createLegacyResultXml } from '../utils/gameFeatureXml'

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
  const size = Math.min(100, parsePositiveInteger(query.size, 20, '每頁筆數', Number.MAX_SAFE_INTEGER))
  const guildId = Number(query.consortiaID ?? -1)
  const level = Number(query.level ?? -1)
  const openApply = Number(query.openApply ?? -1)
  const order = Number(query.order ?? 0)
  if (!Number.isSafeInteger(guildId) || (guildId !== -1 && guildId <= 0)
    || !Number.isSafeInteger(level) || (level !== -1 && level < 1)
    || ![ -1, 0, 1 ].includes(openApply)
    || !Number.isSafeInteger(order) || order < 0 || order > 4) {
    throw createError({ statusCode: 400, statusMessage: '公會清單查詢條件無效。' })
  }
  const search = typeof query.name === 'string' ? query.name.trim().slice(0, 64) : ''
  const options = {
    page,
    size,
    order,
    guildId,
    search,
    level,
    openApply,
  }
  const result = listGuildPage(options)
  const items = (result.guilds as Array<Record<string, unknown>>).map(createLegacyGuildXml)
  const xml = createLegacyResultXml({ total: result.total, value: true, message: 'Success!' }, items)
  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  return deflateSync(Buffer.from(xml, 'utf8'))
})
