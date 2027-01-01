import { readObjectBody } from '../../../utils/requestBody'
import { getAuthenticatedAccount } from '../../../utils/auth'
import { getDatabase } from '../../../db/connection'
import { getCharacterForAccount } from '../../../repositories/gameplayRepository'

interface CreateGuildBody { name?: string; description?: string; openApply?: boolean }

export default defineEventHandler(async (event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const body = await readObjectBody<CreateGuildBody>(event, '公會資料格式無效。')
  if (body.openApply !== undefined && typeof body.openApply !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: '公會申請設定無效。' })
  }
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : ''
  if ([...name].length < 2 || [...name].length > 14) throw createError({ statusCode: 400, statusMessage: '公會名稱須為 2 至 14 個字元。' })
  const character = getCharacterForAccount(account.id)
  if (!character) throw createError({ statusCode: 404, statusMessage: '找不到遊戲角色。' })
  if (character.guild_id) throw createError({ statusCode: 409, statusMessage: '你已經加入公會。' })
  const db = getDatabase()
  try {
    const guildId = db.transaction(() => {
      const inserted = db.prepare(`INSERT INTO game_guilds (name, description, open_apply, owner_character_id, created_at)
        VALUES (?, ?, ?, ?, ?)`).run(name, description, body.openApply === false ? 0 : 1, character.id, Date.now())
      const id = Number(inserted.lastInsertRowid)
      db.prepare("INSERT INTO game_guild_members (guild_id, character_id, role, joined_at) VALUES (?, ?, 'chairman', ?)")
        .run(id, character.id, Date.now())
      return id
    })()
    return { data: { guild: db.prepare('SELECT * FROM game_guilds WHERE id = ?').get(guildId) } }
  } catch (error) {
    if ((error as { code?: string }).code?.startsWith('SQLITE_CONSTRAINT')) throw createError({ statusCode: 409, statusMessage: '公會名稱已使用，或建立資料衝突。' })
    throw error
  }
})
