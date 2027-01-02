import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'

const baseUrl = process.env.AUTH_TEST_BASE_URL || 'http://127.0.0.1:3000'
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const username = `ci_${suffix}`.slice(0, 32)
const email = `ci-${suffix}@example.test`
const password = 'TestPassword-2026!'

async function request(path, { method = 'GET', body, cookie } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (cookie) headers.cookie = cookie
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  })
  const text = await response.text()
  let data
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { response, data, setCookies: response.headers.getSetCookie?.() || [] }
}

function cookieFrom(result) {
  const header = result.setCookies.find(value => value.startsWith('ddtank_session='))
  assert.ok(header, 'Expected server to issue ddtank_session cookie')
  return header.split(';', 1)[0]
}

const invalid = await request('/api/v1/auth/register', {
  method: 'POST',
  body: { username: 'x', email, password, passwordConfirm: password },
})
assert.equal(invalid.response.status, 400, 'Reject invalid registration input')

const registered = await request('/api/v1/auth/register', {
  method: 'POST',
  body: { username, email, password, passwordConfirm: password },
})
assert.equal(registered.response.status, 200, 'Register account')
assert.equal(registered.data?.data?.account?.username, username)
const registrationCookie = cookieFrom(registered)

const meAfterRegister = await request('/api/v1/auth/me', { cookie: registrationCookie })
assert.equal(meAfterRegister.response.status, 200)
assert.equal(meAfterRegister.data?.data?.account?.email, email, 'Registration should create an authenticated session')

const unauthenticatedGameLaunch = await request('/api/v1/game/launch', { method: 'POST' })
assert.equal(unauthenticatedGameLaunch.response.status, 401, 'Reject game launch without a website session')

const gameLaunch = await request('/api/v1/game/launch', {
  method: 'POST',
  cookie: registrationCookie,
})
assert.equal(gameLaunch.response.status, 200, `Issue a temporary game launch ticket: ${JSON.stringify(gameLaunch.data)}`)
assert.equal(gameLaunch.data?.data?.user, username.toLowerCase())
assert.match(gameLaunch.data?.data?.key || '', /^[0-9A-F-]{36}$/)
assert.equal(gameLaunch.data?.data?.configUrl, process.env.NUXT_GAME_CONFIG_URL)
assert.equal(gameLaunch.data?.data?.swfUrl, process.env.NUXT_GAME_SWF_URL)
assert.equal(gameLaunch.data?.data?.socketProxy?.[0]?.host, '127.0.0.1')
assert.equal(gameLaunch.data?.data?.socketProxy?.[0]?.port, 39501)
const socketProxyUrl = new URL(gameLaunch.data.data.socketProxy[0].proxyUrl)
const ticketExpiry = socketProxyUrl.searchParams.get('expires')
const expectedProxySignature = createHmac('sha256', process.env.NUXT_GAME_SOCKET_PROXY_SECRET)
  .update('ci-echo.' + ticketExpiry)
  .digest('base64url')
assert.equal(socketProxyUrl.pathname, '/ws/ci-echo')
assert.equal(socketProxyUrl.searchParams.get('signature'), expectedProxySignature)

const duplicate = await request('/api/v1/auth/register', {
  method: 'POST',
  body: { username, email: `other-${email}`, password, passwordConfirm: password },
})
assert.equal(duplicate.response.status, 409, 'Reject duplicate username')

const wrongPassword = await request('/api/v1/auth/login', {
  method: 'POST',
  body: { identifier: username, password: 'WrongPassword-2026!' },
})
assert.equal(wrongPassword.response.status, 401, 'Reject incorrect password')

const loginByUsername = await request('/api/v1/auth/login', {
  method: 'POST',
  body: { identifier: username, password },
})
assert.equal(loginByUsername.response.status, 200, 'Login by username')
const usernameLoginCookie = cookieFrom(loginByUsername)
const usernameMe = await request('/api/v1/auth/me', { cookie: usernameLoginCookie })
assert.equal(usernameMe.data?.data?.account?.username, username)

const loginByEmail = await request('/api/v1/auth/login', {
  method: 'POST',
  body: { identifier: email, password },
})
assert.equal(loginByEmail.response.status, 200, 'Login by email')
const emailLoginCookie = cookieFrom(loginByEmail)

const logout = await request('/api/v1/auth/logout', {
  method: 'POST',
  cookie: emailLoginCookie,
})
assert.equal(logout.response.status, 200)
assert.equal(logout.data?.data?.loggedOut, true)

const meAfterLogout = await request('/api/v1/auth/me', { cookie: emailLoginCookie })
assert.equal(meAfterLogout.response.status, 200)
assert.equal(meAfterLogout.data?.data?.account, null, 'Logout must invalidate the session')

console.log('PASS: registration validation')
console.log('PASS: account registration and automatic session')
console.log('PASS: duplicate username rejection')
console.log('PASS: incorrect password rejection')
console.log('PASS: login by username')
console.log('PASS: login by email')
console.log('PASS: session lookup')
console.log('PASS: authenticated temporary game launch ticket and socket proxy configuration')
console.log('PASS: logout and session invalidation')
