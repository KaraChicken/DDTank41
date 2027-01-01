import { createHash, createHmac, randomUUID } from 'node:crypto'
import { getRequestURL, setResponseHeader } from 'h3'
import { getAuthenticatedAccount } from '../../../utils/auth'

interface GameSocketTarget {
  id: string
  host: string
  port: number
}

function readSocketTargets(value: unknown): GameSocketTarget[] {
  let parsed: unknown = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      throw createError({ statusCode: 503, statusMessage: '遊戲連線代理設定格式錯誤。' })
    }
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw createError({ statusCode: 503, statusMessage: '尚未設定遊戲伺服器連線代理。' })
  }

  const ids = new Set<string>()
  return parsed.map((item: unknown) => {
    const target = item as Partial<GameSocketTarget>
    if (
      typeof target.id !== 'string'
      || !/^[A-Za-z0-9_-]{1,64}$/.test(target.id)
      || ids.has(target.id)
      || typeof target.host !== 'string'
      || !/^[A-Za-z0-9.:-]+$/.test(target.host)
      || typeof target.port !== 'number'
      || !Number.isInteger(target.port)
      || (target.port as number) < 1
      || (target.port as number) > 65535
    ) {
      throw createError({ statusCode: 503, statusMessage: '遊戲伺服器連線代理設定無效。' })
    }
    ids.add(target.id)
    return { id: target.id, host: target.host, port: target.port as number }
  })
}

export default defineEventHandler(async (event) => {
  // The response contains a short-lived game credential; never allow intermediary or browser caching.
  setResponseHeader(event, 'Cache-Control', 'no-store, private, max-age=0')
  setResponseHeader(event, 'Pragma', 'no-cache')

  const account = getAuthenticatedAccount(event)
  if (!account) {
    throw createError({ statusCode: 401, statusMessage: '請先登入會員帳號。' })
  }

  const config = useRuntimeConfig(event)
  if (config.gameLaunchEnabled !== true) {
    throw createError({ statusCode: 503, statusMessage: '遊戲入口尚未啟用；請先完成舊會員帳號遷移或綁定驗證。' })
  }
  if (!config.gameLoginUrl || !config.gameLoginKey || !config.gameConfigUrl || !config.gameSocketProxyPublicUrl || !config.gameSocketProxySecret || !config.gameSocketTargets) {
    throw createError({ statusCode: 503, statusMessage: '遊戲登入服務尚未完成設定，會員登入功能不受影響。' })
  }

  const targets = readSocketTargets(config.gameSocketTargets)
  const username = account.username.trim().toLowerCase()
  const temporaryPassword = randomUUID()
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const signature = createHash('md5')
    .update(username + temporaryPassword + timestamp + config.gameLoginKey, 'utf8')
    .digest('hex')
  const content = [username, temporaryPassword, 'srv', 'login', timestamp, signature].join('|')

  let loginUrl: URL
  let proxyBase: URL
  try {
    loginUrl = new URL(config.gameLoginUrl)
    proxyBase = new URL(config.gameSocketProxyPublicUrl)
  } catch {
    throw createError({ statusCode: 503, statusMessage: '遊戲服務網址設定無效。' })
  }

  if (!['http:', 'https:'].includes(loginUrl.protocol) || !['ws:', 'wss:'].includes(proxyBase.protocol)) {
    throw createError({ statusCode: 503, statusMessage: '遊戲登入或連線代理協定設定無效。' })
  }

  loginUrl.searchParams.set('content', content)
  let response: Response
  try {
    response = await fetch(loginUrl, { signal: AbortSignal.timeout(10000) })
  } catch {
    throw createError({ statusCode: 502, statusMessage: '目前無法連線至遊戲登入服務。' })
  }

  const responseText = (await response.text()).trim()
  if (!response.ok || responseText !== '0') {
    throw createError({ statusCode: 502, statusMessage: '遊戲服務未能建立臨時登入憑證。' })
  }

  const expires = Math.floor(Date.now() / 1000) + 8 * 60 * 60
  const socketProxy = targets.map((target) => {
    const signature = createHmac('sha256', config.gameSocketProxySecret)
      .update(target.id + '.' + expires)
      .digest('base64url')
    const proxyUrl = new URL('/ws/' + target.id, proxyBase)
    proxyUrl.searchParams.set('expires', expires.toString())
    proxyUrl.searchParams.set('signature', signature)
    return { host: target.host, port: target.port, proxyUrl: proxyUrl.toString() }
  })

  const requestUrl = getRequestURL(event)
  const basePath = config.app.baseURL.endsWith('/') ? config.app.baseURL : config.app.baseURL + '/'
  const swfUrl = config.gameSwfUrl || new URL(basePath + 'flash/Loading.swf', requestUrl.origin).toString()

  return {
    data: {
      user: username,
      key: temporaryPassword.toUpperCase(),
      swfUrl,
      configUrl: config.gameConfigUrl,
      socketProxy,
    },
  }
})
