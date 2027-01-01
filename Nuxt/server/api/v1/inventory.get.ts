import { getAuthenticatedAccount } from '../../utils/auth'
import { listInventory, requireCharacterId } from '../../repositories/gameplayRepository'

export default defineEventHandler((event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const bagTypeValue = getQuery(event).bagType
  const bagType = bagTypeValue === undefined ? undefined : Number(bagTypeValue)
  if (bagType !== undefined && (!Number.isInteger(bagType) || (bagType !== 0 && bagType !== 1))) {
    throw createError({ statusCode: 400, statusMessage: '背包分類無效。' })
  }
  return { data: { items: listInventory(requireCharacterId(account.id), bagType) } }
})
