import { getAuthenticatedAccount } from '../utils/auth'
import { getDatabase } from '../db/connection'
import { requireCharacterId } from '../repositories/gameplayRepository'
import { createLegacyResultXml, createLegacyItemXml } from '../utils/gameFeatureXml'

export default defineEventHandler((event) => {
  const account = getAuthenticatedAccount(event)
  if (!account) throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  const characterId = requireCharacterId(account.id)
  const requestedId = Number(getQuery(event).ID)
  if (Number.isInteger(requestedId) && requestedId !== characterId) throw createError({ statusCode: 403, statusMessage: '只能讀取自己的裝備資料。' })
  const db = getDatabase()
  const character = db.prepare('SELECT * FROM game_characters WHERE id = ?').get(characterId) as Record<string, unknown>
  const guild = db.prepare('SELECT g.name FROM game_guild_members gm JOIN game_guilds g ON g.id = gm.guild_id WHERE gm.character_id = ?').get(characterId) as { name: string } | undefined
  const attributes: Record<string, unknown> = {
    Agility: character.agility, Attack: character.attack, Colors: character.colors, Skin: character.skin,
    Defence: character.defence, GP: character.gp, Grade: character.grade, Luck: character.luck,
    Hide: 0, Repute: 0, Offer: 0, NickName: character.nickname, ConsortiaName: guild?.name ?? '',
    ConsortiaID: 0, ReputeOffer: 0, ConsortiaHonor: 0, ConsortiaLevel: 0, ConsortiaRepute: 0,
    WinCount: 0, TotalCount: 0, EscapeCount: 0, Sex: Boolean(character.sex), Style: character.style, FightPower: 0,
    value: true, message: 'Success!',
  }
  const guildId = db.prepare('SELECT guild_id FROM game_guild_members WHERE character_id = ?').get(characterId) as { guild_id: number } | undefined
  attributes.ConsortiaID = guildId?.guild_id ?? 0
  const items = db.prepare('SELECT * FROM game_inventory_items WHERE character_id = ? AND is_equipped = 1 ORDER BY slot_id, place').all(characterId) as Array<Record<string, unknown>>
  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  return createLegacyResultXml(attributes, items.map(createLegacyItemXml))
})
