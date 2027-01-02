import { getDatabase } from '../db/connection.ts'

export interface GameCharacter {
  id: number
  account_id: number
  nickname: string
  grade: number
  gp: number
  attack: number
  defence: number
  agility: number
  luck: number
  sex: number
  colors: string
  skin: string
  style: string
  guild_id: number | null
  guild_name: string | null
  guild_role: string | null
}

export function getCharacterForAccount(accountId: number): GameCharacter | undefined {
  return getDatabase().prepare(`
    SELECT c.*, gm.guild_id, g.name AS guild_name, gm.role AS guild_role
    FROM game_characters c
    LEFT JOIN game_guild_members gm ON gm.character_id = c.id
    LEFT JOIN game_guilds g ON g.id = gm.guild_id
    WHERE c.account_id = ?
  `).get(accountId) as GameCharacter | undefined
}

export function requireCharacterId(accountId: number): number {
  const row = getDatabase().prepare('SELECT id FROM game_characters WHERE account_id = ?').get(accountId) as { id: number } | undefined
  if (!row) throw createError({ statusCode: 404, statusMessage: '找不到遊戲角色。' })
  return row.id
}


export interface LegacyEquipmentItem {
  id: number
  template_id: number
  bag_type: number
  count: number
  place: number
  is_bound: number
  valid_days: number
  strengthen_level: number
  attack_compose: number
  defend_compose: number
  agility_compose: number
  luck_compose: number
  color: string
  skin: string
  begin_at: number
  hole1: number
  hole2: number
  hole3: number
  hole4: number
  hole5: number
  hole6: number
  is_judge: number
  hole5_level: number
  hole5_exp: number
  hole6_level: number
  hole6_exp: number
  gold_template_id: number | null
  gold_valid_days: number
  gold_begin_at: number
  latent_energy_current: string
  latent_energy_new: string
  latent_energy_end_at: number
  is_used: number
  pic: string
  refinery_level: number
}

export function listLegacyEquipment(characterId: number): LegacyEquipmentItem[] {
  return getDatabase().prepare(`
    SELECT i.*, COALESCE(t.pic, '') AS pic,
      COALESCE(t.refinery_level, 0) AS refinery_level
    FROM game_inventory_items i
    LEFT JOIN game_item_templates t ON t.template_id = i.template_id
    WHERE i.character_id = ? AND i.bag_type = 0 AND i.place >= 0 AND i.place < 31
    ORDER BY i.place, i.id
  `).all(characterId) as LegacyEquipmentItem[]
}

export function listInventory(characterId: number, bagType?: number) {
  const db = getDatabase()
  const query = bagType === undefined
    ? db.prepare('SELECT * FROM game_inventory_items WHERE character_id = ? ORDER BY bag_type, place, id')
    : db.prepare('SELECT * FROM game_inventory_items WHERE character_id = ? AND bag_type = ? ORDER BY place, id')
  return (bagType === undefined ? query.all(characterId) : query.all(characterId, bagType)) as Array<Record<string, unknown>>
}

export function listGuilds(search = '') {
  const query = getDatabase().prepare(`
    SELECT g.*, c.nickname AS owner_name, COUNT(gm.character_id) AS member_count
    FROM game_guilds g
    JOIN game_characters c ON c.id = g.owner_character_id
    LEFT JOIN game_guild_members gm ON gm.guild_id = g.id
    WHERE (? = '' OR g.name LIKE '%' || ? || '%')
    GROUP BY g.id
    ORDER BY g.level DESC, member_count DESC, g.name COLLATE NOCASE
    LIMIT 100
  `)
  return query.all(search, search)
}

export function listGuildPage(options: { page: number; size: number; order: number; guildId: number; search: string; level: number; openApply: number }) {
  const filters = ['1 = 1']
  const values: Array<string | number> = []
  if (options.search) { filters.push('g.name LIKE ?'); values.push(`%${options.search}%`) }
  if (options.guildId !== -1) { filters.push('g.id = ?'); values.push(options.guildId) }
  if (options.level !== -1) { filters.push('g.level = ?'); values.push(options.level) }
  if (options.openApply !== -1) { filters.push('g.open_apply = ?'); values.push(options.openApply) }
  const where = filters.join(' AND ')
  const db = getDatabase()
  const total = (db.prepare(`SELECT COUNT(*) AS count FROM game_guilds g WHERE ${where}`).get(...values) as { count: number }).count
  const orderBy: Record<number, string> = {
    1: 'g.level DESC',
    2: 'owner_name COLLATE NOCASE',
    3: 'member_count DESC',
    4: 'g.level DESC',
  }
  const rows = db.prepare(`
    SELECT g.*, c.nickname AS owner_name, COUNT(gm.character_id) AS member_count
    FROM game_guilds g JOIN game_characters c ON c.id = g.owner_character_id
    LEFT JOIN game_guild_members gm ON gm.guild_id = g.id
    WHERE ${where}
    GROUP BY g.id
    ORDER BY ${orderBy[options.order] ?? 'g.name COLLATE NOCASE'}, g.id
    LIMIT ? OFFSET ?
  `).all(...values, options.size, (options.page - 1) * options.size)
  return { total, guilds: rows }
}

export function listGuildMembers(guildId: number) {
  return getDatabase().prepare(`
    SELECT c.id, gm.guild_id, c.nickname, c.grade, c.gp, c.attack, c.defence, c.agility, c.luck, gm.role, gm.joined_at
    FROM game_guild_members gm JOIN game_characters c ON c.id = gm.character_id
    WHERE gm.guild_id = ? ORDER BY CASE gm.role WHEN 'chairman' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END, c.nickname COLLATE NOCASE
  `).all(guildId)
}

export function getGuild(guildId: number) {
  return getDatabase().prepare(`
    SELECT g.*, c.nickname AS owner_name, COUNT(gm.character_id) AS member_count
    FROM game_guilds g JOIN game_characters c ON c.id = g.owner_character_id
    LEFT JOIN game_guild_members gm ON gm.guild_id = g.id
    WHERE g.id = ? GROUP BY g.id
  `).get(guildId) as (Record<string, unknown> & { id: number }) | undefined
}
