import { getDatabase } from '../db/connection'
import { createLoginSelectListXml, type LoginListRow } from '../utils/legacyLoginList'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8')
  const query = getQuery(event)
  const username = typeof query.username === 'string' ? query.username.trim().toLowerCase() : ''
  if (!username) return '<Result value="false" message="Fail!" />'

  const rows = getDatabase().prepare(`
    SELECT
      characters.id,
      users.username,
      characters.nickname,
      characters.grade,
      characters.sex,
      guilds.name AS guild_name
    FROM account_users AS users
    INNER JOIN game_characters AS characters ON characters.account_id = users.id
    LEFT JOIN game_guild_members AS members ON members.character_id = characters.id
    LEFT JOIN game_guilds AS guilds ON guilds.id = members.guild_id
    WHERE users.username_normalized = ?
    ORDER BY characters.id ASC
  `).all(username) as LoginListRow[]

  return createLoginSelectListXml(rows)
})
