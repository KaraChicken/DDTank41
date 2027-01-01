import { getDatabase } from '../db/connection'

interface LoginListRow {
  id: number
  username: string
  nickname: string
  grade: number
  sex: number
  guild_name: string | null
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function formatLegacyDate(date: Date): string {
  const pad = (value: number) => value.toString().padStart(2, '0')
  return date.getFullYear()
    + '-' + pad(date.getMonth() + 1)
    + '-' + pad(date.getDate())
    + 'T' + pad(date.getHours())
    + ':' + pad(date.getMinutes())
    + ':' + pad(date.getSeconds())
}

export function createLoginSelectListXml(rows: LoginListRow[], now = new Date()): string {
  const players = rows.filter(row => row.nickname.length > 0)
  if (players.length === 0) return '<Result value="false" message="Fail!" />'

  const lastDate = formatLegacyDate(new Date(now.getTime() - 24 * 60 * 60 * 1000))
  const items = players.map((player) => {
    const attrs: Array<[string, string | number | boolean]> = [
      ['ID', player.id],
      ['UserName', player.username],
      ['NickName', player.nickname],
      ['Grade', player.grade],
      ['Repute', 0],
      ['Sex', player.sex === 1],
      ['WinCount', 0],
      ['TotalCount', 0],
      ['ConsortiaName', player.guild_name ?? ''],
      ['Rename', false],
      ['IsVIP', false],
      ['VIPLevel', 0],
      ['ConsortiaRename', false],
      ['EscapeCount', 0],
      // Existing Nuxt characters are provisioned already; <= 1 returns to character registration.
      ['IsFirst', 2],
      ['LastDate', lastDate],
    ]
    return '<Item ' + attrs.map(([name, value]) => name + '="' + escapeXml(String(value)) + '"').join(' ') + ' />'
  }).join('')

  return '<Result value="true" message="Success!">' + items + '</Result>'
}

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
