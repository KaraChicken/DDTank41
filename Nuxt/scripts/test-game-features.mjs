import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import Database from 'better-sqlite3'
import { inflateSync } from 'node:zlib'

const baseUrl = process.env.FEATURE_TEST_BASE_URL || 'http://127.0.0.1:3000'
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

async function request(path, { method = 'GET', body, cookie } = {}) {
  const headers = {}
  const hasBody = body !== undefined
  if (hasBody) headers['content-type'] = 'application/json'
  if (cookie) headers.cookie = cookie
  const response = await fetch(new URL(path, baseUrl), { method, headers, body: hasBody ? JSON.stringify(body) : undefined })
  const raw = Buffer.from(await response.arrayBuffer())
  let data
  try { data = raw.length ? JSON.parse(raw.toString('utf8')) : null } catch { data = raw }
  return { response, data, raw }
}

function cookieFrom(result) {
  const value = result.response.headers.getSetCookie().find(cookie => cookie.startsWith('ddtank_session='))
  assert.ok(value, 'Expected authenticated session cookie')
  return value.split(';', 1)[0]
}

async function register(label) {
  const username = `feat_${label}_${suffix}`.slice(0, 32)
  const result = await request('/api/v1/auth/register', {
    method: 'POST', body: { username, email: `${username}@example.test`, password: 'FeatureTest-2026!', passwordConfirm: 'FeatureTest-2026!' },
  })
  assert.equal(result.response.status, 200, `Register ${label}: ${JSON.stringify(result.data)}`)
  return { username, cookie: cookieFrom(result) }
}

const nullRegistration = await request('/api/v1/auth/register', { method: 'POST', body: null })
assert.equal(nullRegistration.response.status, 400, 'Reject a null registration body')
const nullLogin = await request('/api/v1/auth/login', { method: 'POST', body: null })
assert.equal(nullLogin.response.status, 400, 'Reject a null login body')

const owner = await register('owner')
const applicant = await register('member')

// Exercise account authentication, duplicate registration and server-side session revocation.
const invalidLogin = await request('/api/v1/auth/login', {
  method: 'POST',
  body: { identifier: owner.username, password: 'Incorrect-FeatureTest-Password!' },
})
assert.equal(invalidLogin.response.status, 401, 'Reject an incorrect password')

const login = await request('/api/v1/auth/login', {
  method: 'POST',
  body: { identifier: owner.username, password: 'FeatureTest-2026!' },
})
assert.equal(login.response.status, 200, 'Authenticate an existing account')
const loginCookie = cookieFrom(login)
const authenticatedProfile = await request('/api/v1/auth/me', { cookie: loginCookie })
assert.equal(authenticatedProfile.data?.data?.account?.username, owner.username)

const duplicateRegistration = await request('/api/v1/auth/register', {
  method: 'POST',
  body: {
    username: owner.username,
    email: `${owner.username}@example.test`,
    password: 'FeatureTest-2026!',
    passwordConfirm: 'FeatureTest-2026!',
  },
})
assert.equal(duplicateRegistration.response.status, 409, 'Reject duplicate account registration')

const logout = await request('/api/v1/auth/logout', { method: 'POST', cookie: loginCookie })
assert.equal(logout.response.status, 200)
assert.equal(logout.data?.data?.loggedOut, true)
const revokedProfile = await request('/api/v1/auth/me', { cookie: loginCookie })
assert.equal(revokedProfile.data?.data?.account, null, 'Logout revokes the persisted session token')

const lobby = await request('/api/v1/lobby', { cookie: owner.cookie })
assert.equal(lobby.response.status, 200, 'Load authenticated lobby')
assert.equal(lobby.data?.data?.character?.nickname, owner.username, 'Registration provisions a game character')

// Verify the legacy MD5 login handshake, no-store response and HMAC socket ticket.
const anonymousLaunch = await request('/api/v1/game/launch', { method: 'POST' })
assert.equal(anonymousLaunch.response.status, 401, 'Game launch requires an authenticated account')
const launch = await request('/api/v1/game/launch', { method: 'POST', cookie: owner.cookie })
assert.equal(launch.response.status, 200, `Create a game launch credential: ${JSON.stringify(launch.data)}`)
assert.match(launch.response.headers.get('cache-control') || '', /no-store/, 'Game launch credentials must not be cached')
const launchData = launch.data?.data
assert.equal(launchData?.user, owner.username.toLowerCase())
assert.match(launchData?.key || '', /^[0-9A-F-]{36}$/, 'Return the legacy uppercase temporary password')
assert.equal(launchData?.swfUrl, 'http://127.0.0.1:3000/flash/Loading.swf')
assert.equal(launchData?.configUrl, 'http://127.0.0.1:4001/config.xml')
assert.equal(launchData?.socketProxy?.length, 1)
const proxyUrl = new URL(launchData.socketProxy[0].proxyUrl)
assert.equal(proxyUrl.pathname, '/ws/ci-echo')
const ticketExpiry = Number(proxyUrl.searchParams.get('expires'))
assert.ok(ticketExpiry > Math.floor(Date.now() / 1000), 'Socket ticket must not already be expired')
const expectedTicket = createHmac('sha256', 'ci-socket-proxy-secret-with-at-least-32-bytes')
  .update(`ci-echo.${ticketExpiry}`)
  .digest('base64url')
assert.equal(proxyUrl.searchParams.get('signature'), expectedTicket, 'Socket ticket must use the configured HMAC secret')

// Exercise the exact legacy SWF URL and prove that its lookup is bound to the browser session.
const loginList = await request(`/Request/LoginSelectList.ashx?username=${encodeURIComponent(owner.username)}`, { cookie: owner.cookie })
assert.equal(loginList.response.status, 200)
assert.match(loginList.raw.toString('utf8'), /<Result value="true"/, 'SWF Request path returns a successful legacy XML envelope')
assert.match(loginList.raw.toString('utf8'), /<Item[^>]*NickName=/, 'SWF receives the authenticated account character')
assert.match(loginList.raw.toString('utf8'), /Sex="(?:true|false)"/, 'Sex uses the legacy C# Boolean XML representation')

const mismatchedLoginList = await request(`/Request/LoginSelectList.ashx?username=${encodeURIComponent(applicant.username)}`, { cookie: owner.cookie })
assert.match(mismatchedLoginList.raw.toString('utf8'), /<Result value="false"/, 'Session cannot enumerate another account characters')
assert.doesNotMatch(mismatchedLoginList.raw.toString('utf8'), /<Item\b/, 'Rejected account lookup contains no character data')

const anonymousLoginList = await request(`/Request/LoginSelectList.ashx?username=${encodeURIComponent(owner.username)}`)
assert.match(anonymousLoginList.raw.toString('utf8'), /<Result value="false"/, 'Anonymous SWF request cannot enumerate characters')

const databasePath = process.env.NUXT_DB_PATH
assert.ok(databasePath, 'NUXT_DB_PATH is required to seed test inventory')
const db = new Database(databasePath)
const ownerId = lobby.data.data.character.id
const now = Date.now()
const insertTemplate = db.prepare(`INSERT INTO game_item_templates
  (template_id, item_name, category_id, can_equip, need_level, bag_type, max_count, is_ring, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
insertTemplate.run(701, '測試裝備', 1, 1, 1, 0, 1, 0, now, now)
insertTemplate.run(702, '不可裝備道具', 10, 0, 1, 0, 99, 0, now, now)
insertTemplate.run(703, '高等級裝備', 2, 1, 2, 0, 1, 0, now, now)
insertTemplate.run(704, '過期裝備', 3, 1, 1, 0, 1, 0, now, now)
insertTemplate.run(705, '戒指一', 8, 1, 1, 0, 1, 1, now, now)
insertTemplate.run(706, '戒指二', 8, 1, 1, 0, 1, 1, now, now)
insertTemplate.run(707, '戒指三', 8, 1, 1, 0, 1, 1, now, now)
const insertItem = db.prepare(`INSERT INTO game_inventory_items
  (character_id, template_id, item_name, category_id, slot_id, bag_type, count, place, begin_at, valid_days, is_used)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
insertItem.run(ownerId, 701, '測試裝備', 1, 1, 0, 1, 31, now, 0, 0)
insertItem.run(ownerId, 702, '不可裝備道具', 10, 10, 0, 1, 32, now, 0, 0)
insertItem.run(ownerId, 703, '高等級裝備', 2, 2, 0, 1, 33, now, 0, 0)
insertItem.run(ownerId, 704, '過期裝備', 3, 3, 0, 1, 34, now - 2 * 24 * 60 * 60 * 1000, 1, 1)
insertItem.run(ownerId, 705, '戒指一', 8, 8, 0, 1, 35, now, 0, 0)
insertItem.run(ownerId, 706, '戒指二', 8, 8, 0, 1, 36, now, 0, 0)
insertItem.run(ownerId, 707, '戒指三', 8, 8, 0, 1, 37, now, 0, 0)
db.close()

const invalidBagType = await request('/api/v1/inventory?bagType=2', { cookie: owner.cookie })
assert.equal(invalidBagType.response.status, 400, 'Reject unsupported inventory bag types')
const inventory = await request('/api/v1/inventory', { cookie: owner.cookie })
assert.equal(inventory.response.status, 200)
assert.equal(inventory.data?.data?.items?.length, 7, 'Load owned inventory and ring-slot fixtures')
const itemId = inventory.data.data.items.find(item => item.template_id === 701).id
const nullEquip = await request(`/api/v1/inventory/${itemId}/equip`, { method: 'POST', body: null, cookie: owner.cookie })
assert.equal(nullEquip.response.status, 400, 'Reject a null equipment body')
const equip = await request(`/api/v1/inventory/${itemId}/equip`, { method: 'POST', body: { equipped: true }, cookie: owner.cookie })
assert.equal(equip.response.status, 200, `Equip an owned item: ${JSON.stringify(equip.data)}`)
assert.equal(equip.data?.data?.equipped, true)
assert.equal(equip.data?.data?.place, 0, 'Category 1 equipment occupies legacy slot 0')
const equippedXml = await request('/LoadUserEquip.ashx', { cookie: owner.cookie })
assert.equal(equippedXml.response.status, 200)
assert.match(equippedXml.raw.toString('utf8'), /<Result[^>]*Agility="10"/)
assert.match(equippedXml.raw.toString('utf8'), /<Item[^>]*IsUsed="true"[^>]*ItemID="\d+"/)
const itemsXml = await request('/LoadUserItems.ashx', { cookie: owner.cookie })
assert.equal(itemsXml.response.status, 200)
assert.match(itemsXml.raw.toString('utf8'), /<Item[^>]*TemplateID="701"/)
assert.match(itemsXml.raw.toString('utf8'), /<Item[^>]*IsUsed="true"[^>]*TemplateID="701"/, 'Legacy IsUsed reflects item validity state, not equipped state')

const unequip = await request(`/api/v1/inventory/${itemId}/equip`, { method: 'POST', body: { equipped: false }, cookie: owner.cookie })
assert.equal(unequip.response.status, 200, 'Unequip an owned item')
const dbAfterUnequip = new Database(databasePath)
const unequippedItem = dbAfterUnequip.prepare('SELECT place, is_equipped, is_used FROM game_inventory_items WHERE id = ?').get(itemId)
dbAfterUnequip.close()
assert.equal(unequippedItem.place, 31, 'Unequipped item returns to first free bag slot')
assert.equal(unequippedItem.is_equipped, 0)
assert.equal(unequippedItem.is_used, 1, 'Using a time-limited item starts its validity clock')

for (const [templateId, expectedMessage] of [[702, 'non-equip'], [703, 'level'], [704, 'expired']]) {
  const blockedItem = inventory.data.data.items.find(item => item.template_id === templateId)
  const blocked = await request(`/api/v1/inventory/${blockedItem.id}/equip`, {
    method: 'POST', body: { equipped: true }, cookie: owner.cookie,
  })
  assert.equal(blocked.response.status, 409, `Reject invalid equipment: ${expectedMessage}`)
}

// Both legacy ring slots may be filled, but a third ring must never overwrite either slot.
for (const [templateId, expectedPlace] of [[705, 7], [706, 8]]) {
  const ring = inventory.data.data.items.find(item => item.template_id === templateId)
  const equippedRing = await request(`/api/v1/inventory/${ring.id}/equip`, {
    method: 'POST', body: { equipped: true }, cookie: owner.cookie,
  })
  assert.equal(equippedRing.response.status, 200)
  assert.equal(equippedRing.data?.data?.place, expectedPlace)
}
const thirdRing = inventory.data.data.items.find(item => item.template_id === 707)
const rejectedThirdRing = await request(`/api/v1/inventory/${thirdRing.id}/equip`, {
  method: 'POST', body: { equipped: true }, cookie: owner.cookie,
})
assert.equal(rejectedThirdRing.response.status, 409, 'Reject a third ring when both ring slots are occupied')
const ringDb = new Database(databasePath)
const ringSlots = ringDb.prepare('SELECT template_id, place, is_equipped FROM game_inventory_items WHERE template_id BETWEEN 705 AND 707 ORDER BY template_id').all()
ringDb.close()
assert.deepEqual(ringSlots, [
  { template_id: 705, place: 7, is_equipped: 1 },
  { template_id: 706, place: 8, is_equipped: 1 },
  { template_id: 707, place: 37, is_equipped: 0 },
], 'Ring slot exhaustion must preserve both equipped rings and the third item in the bag')

const invalidUnchain = await request('/api/v1/inventory/unchain', {
  method: 'POST', body: { fromSlot: 31 }, cookie: owner.cookie,
})
assert.equal(invalidUnchain.response.status, 400, 'Reject an inventory slot as an equipment slot')
const unchain = await request('/api/v1/inventory/unchain', {
  method: 'POST', body: { fromSlot: 7 }, cookie: owner.cookie,
})
assert.equal(unchain.response.status, 200, 'Unchain an equipped item by legacy equipment slot')
assert.equal(unchain.data?.data?.moved, true)
assert.equal(unchain.data?.data?.toSlot, 35, 'Unchained item moves to the first available inventory slot')

const nullGuild = await request('/api/v1/guilds', { method: 'POST', body: null, cookie: owner.cookie })
assert.equal(nullGuild.response.status, 400, 'Reject a null guild-creation body')
const invalidGuildOption = await request('/api/v1/guilds', {
  method: 'POST',
  body: { name: `Bad${suffix.slice(-4)}`, openApply: 'false' },
  cookie: owner.cookie,
})
assert.equal(invalidGuildOption.response.status, 400, 'Reject non-boolean guild application settings')
const created = await request('/api/v1/guilds', { method: 'POST', body: { name: `G${suffix.slice(-5)}`, description: 'Feature test guild', openApply: false }, cookie: owner.cookie })
assert.equal(created.response.status, 200, `Create guild: ${JSON.stringify(created.data)}`)
const guildId = created.data.data.guild.id
const invalidApplicationGuildId = await request('/api/v1/guilds/not-a-number/applications', { cookie: owner.cookie })
assert.equal(invalidApplicationGuildId.response.status, 400, 'Reject invalid guild IDs before querying applications')
const guildList = await request('/api/v1/guilds', { cookie: applicant.cookie })
assert.equal(guildList.data.data.guilds.length > 0, true, 'Search/list guilds')
const application = await request(`/api/v1/guilds/${guildId}/join`, { method: 'POST', cookie: applicant.cookie })
assert.equal(application.data.data.state, 'pending', 'Closed guilds create applications')
const applications = await request(`/api/v1/guilds/${guildId}/applications`, { cookie: owner.cookie })
assert.equal(applications.data.data.applications.length, 1, 'Guild owner can inspect applications')
const applicantId = (await request('/api/v1/lobby', { cookie: applicant.cookie })).data.data.character.id
const nullReview = await request(`/api/v1/guilds/${guildId}/applications/${applicantId}/review`, { method: 'POST', body: null, cookie: owner.cookie })
assert.equal(nullReview.response.status, 400, 'Reject a null application-review body')
const review = await request(`/api/v1/guilds/${guildId}/applications/${applicantId}/review`, { method: 'POST', body: { approve: true }, cookie: owner.cookie })
assert.equal(review.response.status, 200, 'Guild owner can approve an application')
const members = await request(`/api/v1/guilds/${guildId}/members`, { cookie: applicant.cookie })
assert.equal(members.data.data.members.length, 2, 'List guild members after approval')
const legacyMembers = await request(`/ConsortiaUsersList.ashx?page=1&size=10&order=0&consortiaID=${guildId}&userID=-1&state=-1`, { cookie: owner.cookie })
assert.equal(legacyMembers.response.status, 200)
assert.match(legacyMembers.raw.toString('utf8'), /<Item[^>]*UserName=/, 'Match legacy ConsortiaUsersList XML response')
const leaveOwner = await request(`/api/v1/guilds/${guildId}/leave`, { method: 'POST', cookie: owner.cookie })
assert.equal(leaveOwner.response.status, 409, 'Chairman cannot leave without transfer')
const leaveMember = await request(`/api/v1/guilds/${guildId}/leave`, { method: 'POST', cookie: applicant.cookie })
assert.equal(leaveMember.response.status, 200, 'Member can leave guild')

// Exercise rejection and capacity checks through the same HTTP API used by the UI.
const applicantGuild = await request('/api/v1/guilds', {
  method: 'POST',
  body: { name: `R${suffix.slice(-5)}`, description: 'Application review test', openApply: false },
  cookie: applicant.cookie,
})
assert.equal(applicantGuild.response.status, 200, 'Former member can create a guild after leaving')
const applicantGuildId = applicantGuild.data.data.guild.id
const rejectedApplicant = await register('reject')
const rejectedJoin = await request(`/api/v1/guilds/${applicantGuildId}/join`, {
  method: 'POST', cookie: rejectedApplicant.cookie,
})
assert.equal(rejectedJoin.response.status, 200)
assert.equal(rejectedJoin.data.data.state, 'pending', 'Closed guild creates a pending application')
const rejectedCharacterId = (await request('/api/v1/lobby', { cookie: rejectedApplicant.cookie })).data.data.character.id
const rejectReview = await request(`/api/v1/guilds/${applicantGuildId}/applications/${rejectedCharacterId}/review`, {
  method: 'POST', body: { approve: false }, cookie: applicant.cookie,
})
assert.equal(rejectReview.response.status, 200, 'Guild owner can reject an application')
assert.equal(rejectReview.data.data.approved, false)
const remainingApplications = await request(`/api/v1/guilds/${applicantGuildId}/applications`, { cookie: applicant.cookie })
assert.equal(remainingApplications.data.data.applications.length, 0, 'Rejected applications no longer appear in pending list')

const capacityDb = new Database(databasePath)
capacityDb.prepare('UPDATE game_guilds SET max_members = 1 WHERE id = ?').run(applicantGuildId)
capacityDb.close()
const capacityApplicant = await register('capacity')
const fullGuildJoin = await request(`/api/v1/guilds/${applicantGuildId}/join`, {
  method: 'POST', cookie: capacityApplicant.cookie,
})
assert.equal(fullGuildJoin.response.status, 409, 'Full guild rejects additional membership requests')

const legacyGuilds = await request(`/ConsortiaList.ashx?page=1&size=10&order=0&consortiaID=-1&name=&level=-1&openApply=-1`, { cookie: owner.cookie })
assert.equal(legacyGuilds.response.status, 200)
assert.match(inflateSync(legacyGuilds.raw).toString('utf8'), /<Item[^>]*ConsortiaName=/, 'Match compressed legacy ConsortiaList response')
const invalidLegacyGuildPage = await request('/ConsortiaList.ashx?page=9007199254740992&size=10&order=0&consortiaID=-1&level=-1&openApply=-1', { cookie: owner.cookie })
assert.equal(invalidLegacyGuildPage.response.status, 400, 'Reject unsafe legacy guild pagination values')
const invalidLegacyMemberPage = await request(`/ConsortiaUsersList.ashx?page=1e100&size=10&order=0&consortiaID=${guildId}&userID=-1&state=-1`, { cookie: owner.cookie })
assert.equal(invalidLegacyMemberPage.response.status, 400, 'Reject unsafe legacy member pagination values')

console.log('PASS: lobby character provisioning and profile load')
console.log('PASS: inventory ownership, equip state, and legacy LoadUser XML routes')
console.log('PASS: guild create/list/apply/approve/reject/member listing/leave/capacity rules')
console.log('PASS: compressed legacy ConsortiaList and ConsortiaUsersList XML routes')
