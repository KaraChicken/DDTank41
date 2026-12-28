import { getAuthenticatedAccount } from '../utils/auth'
import { listInventory, requireCharacterId } from '../repositories/gameplayRepository'
import { createLegacyResultXml, createLegacyItemXml } from '../utils/gameFeatureXml'

export default defineEventHandler((event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const characterId = requireCharacterId(account.id)
  const requestedId = Number(getQuery(event).ID)
  if (Number.isInteger(requestedId) && requestedId !== characterId) throw createError({ statusCode: 403, statusMessage: '只能讀取自己的背包。' })
  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  return createLegacyResultXml({ value: true, message: 'Success!' }, listInventory(characterId).map(createLegacyItemXml))
})
