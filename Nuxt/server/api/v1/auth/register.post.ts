import { readObjectBody } from '../../../utils/requestBody'
import { createAccountSession, hashPassword } from '../../../utils/auth'
import { getDatabase } from '../../../db/connection'

interface RegisterBody {
  username?: string
  email?: string
  password?: string
  passwordConfirm?: string
}

export default defineEventHandler(async (event) => {
  const body = await readObjectBody<RegisterBody>(event, '註冊資料格式無效。')
  const username = typeof body.username === 'string' ? body.username.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const passwordConfirm = typeof body.passwordConfirm === 'string' ? body.passwordConfirm : ''

  if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
    throw createError({ statusCode: 400, statusMessage: '帳號須為 3 至 32 個英數字、底線、句點或連字號。' })
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createError({ statusCode: 400, statusMessage: '請輸入有效的電子郵件地址。' })
  }
  if (password.length < 8 || password.length > 128) {
    throw createError({ statusCode: 400, statusMessage: '密碼長度須為 8 至 128 個字元。' })
  }
  if (password !== passwordConfirm) {
    throw createError({ statusCode: 400, statusMessage: '兩次輸入的密碼不一致。' })
  }

  const db = getDatabase()
  try {
    const usernameNormalized = username.toLowerCase()
    const emailNormalized = email.toLowerCase()
    const existingAccount = db.prepare(`
      SELECT 1 FROM account_users
      WHERE username_normalized = ? OR email_normalized = ?
    `).get(usernameNormalized, emailNormalized)
    if (existingAccount) {
      throw createError({ statusCode: 409, statusMessage: '帳號或電子郵件已經被使用。' })
    }

    const passwordHash = await hashPassword(password)
    const now = Date.now()
    const accountId = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO account_users (
          username, username_normalized, email, email_normalized,
          password_hash, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        username,
        usernameNormalized,
        email,
        emailNormalized,
        passwordHash,
        now,
        now,
      )
      const id = Number(result.lastInsertRowid)
      db.prepare('INSERT INTO game_characters (account_id, nickname, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run(id, username, now, now)
      return id
    })()
    createAccountSession(event, accountId)

    return {
      data: {
        account: { id: accountId, username, email },
      },
    }
  } catch (error) {
    if ((error as { code?: string }).code?.startsWith('SQLITE_CONSTRAINT')) {
      throw createError({ statusCode: 409, statusMessage: '帳號或電子郵件已經被使用。' })
    }
    throw error
  }
})
