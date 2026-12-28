function escapeXml(value: unknown): string {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll("'", '&apos;')
}

export function formatLegacyDate(value: unknown): string {
  const date = new Date(Number(value))
  if (!Number.isFinite(date.getTime())) return '1970-01-01 00:00:00'
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')} ${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}:${String(date.getUTCSeconds()).padStart(2, '0')}`
}

export function legacyAttributes(attributes: Record<string, unknown>): string {
  return Object.entries(attributes).map(([key, value]) => ` ${key}="${escapeXml(value) }"`).join('')
}

export function createLegacyItemXml(item: Record<string, unknown>): string {
  return `<Item${legacyAttributes({
    AgilityCompose: item.agility_compose,
    AttackCompose: item.attack_compose,
    BeginDate: formatLegacyDate(item.begin_at),
    Color: item.color,
    Skin: item.skin,
    Count: item.count,
    DefendCompose: item.defend_compose,
    IsBinds: Boolean(item.is_bound),
    IsUsed: Boolean(item.is_equipped),
    IsJudge: false,
    ItemID: item.id,
    LuckCompose: item.luck_compose,
    Place: item.place,
    StrengthenLevel: item.strengthen_level,
    TemplateID: item.template_id,
    UserID: item.character_id,
    BagType: item.bag_type,
    ValidDate: item.valid_days,
    Hole1: item.hole1,
    Hole2: item.hole2,
    Hole3: item.hole3,
    Hole4: item.hole4,
    Hole5: item.hole5,
    Hole6: item.hole6,
  })} />`
}

export function createLegacyResultXml(attributes: Record<string, unknown>, items: string[] = []): string {
  return `<Result${legacyAttributes(attributes)}>${items.join('')}</Result>`
}

export function createLegacyGuildXml(guild: Record<string, unknown>): string {
  const created = formatLegacyDate(guild.created_at)
  return `<Item${legacyAttributes({
    ConsortiaID: guild.id,
    BuildDate: created,
    CelebCount: 0,
    ChairmanID: guild.owner_character_id,
    ChairmanName: guild.owner_name,
    ChairmanTypeVIP: 0,
    ChairmanVIPLevel: 0,
    ConsortiaName: guild.name,
    CreatorID: guild.owner_character_id,
    CreatorName: guild.owner_name,
    Description: guild.description,
    Honor: 0,
    IP: '',
    Level: guild.level,
    MaxCount: guild.max_members,
    Placard: guild.announcement,
    Repute: 0,
    Count: guild.member_count,
    Riches: 0,
    FightPower: 0,
    DeductDate: created,
    AddDayHonor: 0,
    AddDayRiches: 0,
    AddWeekHonor: 0,
    AddWeekRiches: 0,
    LastDayRiches: 0,
    OpenApply: Boolean(guild.open_apply),
    StoreLevel: 0,
    SmithLevel: 0,
    ShopLevel: 0,
    BufferLevel: 0,
    ConsortiaGiftGp: 0,
    ConsortiaAddDayGiftGp: 0,
    ConsortiaAddWeekGiftGp: 0,
    Port: 0,
    IsVoting: false,
    VoteRemainDay: 3,
    CharmGP: 0,
    BadgeBuyTime: '',
    BadgeID: 0,
    ValidDate: 0,
  })} />`
}

export function createLegacyGuildMemberXml(member: Record<string, unknown>): string {
  return `<Item${legacyAttributes({
    ID: member.id,
    ConsortiaID: member.guild_id,
    DutyID: member.role === 'chairman' ? 0 : member.role === 'officer' ? 1 : 2,
    DutyName: member.role,
    GP: member.gp,
    Level: member.grade,
    Grade: member.grade,
    Right: 0,
    DutyLevel: member.grade,
    Offer: 0,
    RatifierID: 0,
    RatifierName: '',
    Remark: '',
    Repute: 0,
    State: 1,
    UserID: member.id,
    Hide: 0,
    Colors: '',
    Skin: '',
    Style: '',
    LastDate: formatLegacyDate(member.joined_at),
    Sex: false,
    IsBanChat: false,
    WinCount: 0,
    TotalCount: 0,
    EscapeCount: 0,
    RichesOffer: 0,
    RichesRob: 0,
    Nimbus: 0,
    LoginName: '',
    UserName: member.nickname,
    FightPower: 0,
    Rank: '',
    AchievementPoint: 0,
    IsDiplomatism: true,
    IsDownGrade: true,
    IsEditorPlacard: true,
    IsEditorDescription: true,
    IsExpel: true,
    IsEditorUser: true,
    IsInvite: false,
    IsManageDuty: true,
    IsUpGrade: false,
    typeVIP: 0,
    VIPLevel: 0,
    IsRatify: true,
    IsChat: true,
    TotalRichesOffer: 0,
  })} />`
}
