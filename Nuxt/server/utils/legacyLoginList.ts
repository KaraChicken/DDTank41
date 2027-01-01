export interface LoginListRow {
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
  if (rows.length === 0) return '<Result value="false" message="Fail!" />'

  const players = rows.filter(row => row.nickname.length > 0)
  if (players.length === 0) return '<Result value="true" message="Success!" />'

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
      ['IsFirst', 2],
      ['LastDate', lastDate],
    ]
    return '<Item ' + attrs.map(([name, value]) => name + '="' + escapeXml(String(value)) + '"').join(' ') + ' />'
  }).join('')

  return '<Result value="true" message="Success!">' + items + '</Result>'
}
