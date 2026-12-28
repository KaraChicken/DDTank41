import { deflateSync } from 'node:zlib'
import { getAuthenticatedAccount } from '../utils/auth'
import { getDatabase } from '../db/connection'
import { listGuildPage } from '../repositories/gameplayRepository'
import { createLegacyGuildXml, createLegacyResultXml } from '../utils/gameFeatureXml'

export default defineEventHandler((event) => {
  if (!getAuthenticatedAccount(event)) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const query = getQuery(event)
  const page = Math.max(1, Number(query.page) || 1)
  const size = Math.min(100, Math.max(1, Number(query.size) || 20))
  const options = {
    page,
    size,
    order: Number(query.order) || 0,
    guildId: Number(query.consortiaID ?? -1),
    search: typeof query.name === 'string' ? query.name : '',
    level: Number(query.level ?? -1),
    openApply: Number(query.openApply ?? -1),
  }
  const result = listGuildPage(options)
  const items = (result.guilds as Array<Record<string, unknown>>).map(createLegacyGuildXml)
  const xml = createLegacyResultXml({ total: result.total, value: true, message: 'Success!' }, items)
  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  return deflateSync(Buffer.from(xml, 'utf8'))
})
