import { readObjectBody } from '../../../utils/requestBody'
import { createAccountSession, findAccountByIdentifier, verifyPassword } from '../../../utils/auth'

interface LoginBody {
  identifier?: string
  password?: string
}

export default defineEventHandler(async (event) => {
  const body = await readObjectBody<LoginBody>(event, '登入資料格式無效。')
  const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!identifier || !password || identifier.length > 254 || password.length > 128) {
    throw createError({ statusCode: 400, statusMessage: '請輸入帳號及密碼。' })
  }

  const account = findAccountByIdentifier(identifier)
  if (!account || !(await verifyPassword(password, account.password_hash))) {
    throw createError({ statusCode: 401, statusMessage: '帳號或密碼錯誤。' })
  }

  createAccountSession(event, account.id)
  return {
    data: {
      account: { id: account.id, username: account.username, email: account.email },
    },
  }
})
