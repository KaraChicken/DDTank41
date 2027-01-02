import { createHash, createHmac, randomUUID } from 'node:crypto'
import { getRequestURL, setResponseHeader } from 'h3'
import { getAuthenticatedAccount, issueGameLoginTicket } from '../../../utils/auth'
import { parseGameSocketTargets, type GameSocketTarget } from '../../../utils/gameSocketTargets'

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
  const directTcpLogin = config.gameTcpEnabled === true
  if (
    (!directTcpLogin && (typeof config.gameLoginUrl !== 'string' || !config.gameLoginUrl
      || typeof config.gameLoginKey !== 'string' || !config.gameLoginKey))
    || typeof config.gameConfigUrl !== 'string' || !config.gameConfigUrl
    || typeof config.gameSocketProxyPublicUrl !== 'string' || !config.gameSocketProxyPublicUrl
    || typeof config.gameSocketProxySecret !== 'string' || !config.gameSocketProxySecret
    || !config.gameSocketTargets
  ) {
    throw createError({ statusCode: 503, statusMessage: '遊戲登入服務尚未完成設定，會員登入功能不受影響。' })
  }
  if (Buffer.byteLength(config.gameSocketProxySecret, 'utf8') < 32) {
    throw createError({ statusCode: 503, statusMessage: '遊戲連線代理密鑰至少需要 32 個 UTF-8 位元組。' })
  }

  let targets: GameSocketTarget[]
  try {
    targets = parseGameSocketTargets(config.gameSocketTargets)
  } catch (error) {
    throw createError({
      statusCode: 503,
      statusMessage: error instanceof Error ? error.message : '遊戲伺服器連線代理設定無效。',
    })
  }
  const username = account.username.trim().toLowerCase()
  const temporaryPassword = randomUUID()
  const expires = Math.floor(Date.now() / 1000) + 8 * 60 * 60

  let proxyBase: URL
  try {
    proxyBase = new URL(config.gameSocketProxyPublicUrl)
  } catch {
    throw createError({ statusCode: 503, statusMessage: '遊戲連線代理網址設定無效。' })
  }
  if (!['ws:', 'wss:'].includes(proxyBase.protocol)) {
    throw createError({ statusCode: 503, statusMessage: '遊戲連線代理協定設定無效。' })
  }

  if (directTcpLogin) {
    // The SWF sends this key as the password field of LOGIN opcode 1.
    // Store only its SHA-256 digest; the TCP handler consumes it exactly once.
    issueGameLoginTicket(account.id, temporaryPassword.toUpperCase(), expires * 1000)
  } else {
    const timestamp = Math.floor(Date.now() / 1000).toString()
    const signature = createHash('md5')
      .update(username + temporaryPassword + timestamp + config.gameLoginKey, 'utf8')
      .digest('hex')
    const content = [username, temporaryPassword, 'srv', 'login', timestamp, signature].join('|')

    let loginUrl: URL
    try {
      loginUrl = new URL(config.gameLoginUrl)
    } catch {
      throw createError({ statusCode: 503, statusMessage: '遊戲登入服務網址設定無效。' })
    }
    if (!['http:', 'https:'].includes(loginUrl.protocol)) {
      throw createError({ statusCode: 503, statusMessage: '遊戲登入服務協定設定無效。' })
    }
    loginUrl.searchParams.set('content', content)
    let response: Response
    let responseText: string
    try {
      response = await fetch(loginUrl, { signal: AbortSignal.timeout(10000) })
      responseText = (await response.text()).trim()
    } catch {
      throw createError({ statusCode: 502, statusMessage: '目前無法連線至遊戲登入服務。' })
    }

    if (!response.ok || responseText !== '0') {
      throw createError({ statusCode: 502, statusMessage: '遊戲服務未能建立臨時登入憑證。' })
    }
  }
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
