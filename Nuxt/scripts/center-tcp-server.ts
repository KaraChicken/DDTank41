import {
  createCenterTcpServer,
  type CenterTcpServerOptions,
} from '../server/services/centerTcpServer.ts'
import { createServer as createHttpServer } from 'node:http'
import sax from 'sax'
import { openDatabase } from '../server/db/connection.ts'
import {
  loadCenterRuntimeConfig,
  saveCenterRuntimeConfig,
} from '../server/services/centerRuntimeConfigRepository.ts'
import type { Socket } from 'node:net'

type ConfiguredCenterServer = CenterTcpServerOptions['servers'][number] & {
  secret: string
}

interface XmlNode {
  name: string
  text: string
  children: XmlNode[]
}

interface CenterOperationResult {
  result: unknown
  outputs?: Record<string, unknown>
}

function xmlLocalName(name: string): string {
  const colon = name.lastIndexOf(':')
  return colon === -1 ? name : name.slice(colon + 1)
}

function parseSoapOperation(xml: string, soapAction: string | undefined): {
  operation: string
  args: Record<string, string>
} {
  const roots: XmlNode[] = []
  const stack: XmlNode[] = []
  const parser = sax.parser(true, { trim: true })
  parser.onopentag = (tag) => {
    const node: XmlNode = { name: xmlLocalName(tag.name), text: '', children: [] }
    const parent = stack[stack.length - 1]
    if (parent) parent.children.push(node)
    else roots.push(node)
    stack.push(node)
  }
  parser.ontext = value => {
    const current = stack[stack.length - 1]
    if (current) current.text += value
  }
  parser.oncdata = value => {
    const current = stack[stack.length - 1]
    if (current) current.text += value
  }
  parser.onclosetag = () => { stack.pop() }
  parser.write(xml).close()

  const envelope = roots.find(root => root.name === 'Envelope')
  const body = envelope?.children.find(child => child.name === 'Body')
  const operationNode = body?.children[0]
  if (!operationNode) throw new Error('CenterService SOAP body has no operation.')
  const headerOperation = soapAction?.replace(/^\s*"|"\s*$/g, '').split('/').pop()
  const operation = headerOperation || operationNode.name
  if (operation !== operationNode.name) throw new Error('CenterService SOAPAction does not match the body operation.')

  const args: Record<string, string> = {}
  for (const child of operationNode.children) args[child.name] = child.text.trim()
  return { operation, args }
}

function escapeXml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  })[character]!)
}

function soapBoolean(value: string | undefined, field: string): boolean {
  if (value === 'true' || value === '1') return true
  if (value === 'false' || value === '0') return false
  throw new TypeError(`${field} must be a SOAP boolean.`)
}

function soapInteger(value: string | undefined, field: string): number {
  if (value === undefined || !/^-?\d+$/.test(value)) throw new TypeError(`${field} must be a SOAP integer.`)
  const number = Number(value)
  if (!Number.isSafeInteger(number)) throw new TypeError(`${field} is outside the supported integer range.`)
  return number
}

function parsePort(value: string | undefined): number {
  const port = value === undefined ? 9202 : Number(value)
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new TypeError('NUXT_CENTER_TCP_PORT must be an integer from 1 to 65535.')
  }
  return port
}

function parsePositiveInteger(value: string | undefined, fallback: number, name: string): number {
  const parsed = value === undefined ? fallback : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > Math.floor(2_147_483_647 / 60_000)) {
    throw new TypeError(`${name} must be a positive integer whose minute interval fits the Node timer range.`)
  }
  return parsed
}

function parseBoolean(value: string | undefined, fallback: boolean, name: string): boolean {
  if (value === undefined) return fallback
  if (value.toLowerCase() === 'true') return true
  if (value.toLowerCase() === 'false') return false
  throw new TypeError(`${name} must be true or false.`)
}

function loadServers(value: string | undefined): ConfiguredCenterServer[] {
  if (!value) throw new TypeError('NUXT_CENTER_TCP_SERVERS must be configured.')

  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new TypeError('NUXT_CENTER_TCP_SERVERS must be valid JSON.')
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new TypeError('NUXT_CENTER_TCP_SERVERS must be a non-empty JSON array.')
  }

  return parsed.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new TypeError(`NUXT_CENTER_TCP_SERVERS[${index}] must be an object.`)
    }
    const server = entry as Record<string, unknown>
    if (
      !Number.isSafeInteger(server.id)
      || typeof server.name !== 'string'
      || typeof server.ip !== 'string'
      || !Number.isSafeInteger(server.port)
      || !Number.isSafeInteger(server.lowestLevel)
      || !Number.isSafeInteger(server.mustLevel)
      || !Number.isSafeInteger(server.total)
      || typeof server.secret !== 'string'
    ) {
      throw new TypeError(`NUXT_CENTER_TCP_SERVERS[${index}] has invalid fields.`)
    }
    return server as unknown as ConfiguredCenterServer
  })
}

function loadSystemNotices(value: string | undefined): string[] {
  if (value === undefined || value === '') return []
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new TypeError('NUXT_CENTER_SYSTEM_NOTICES must be a JSON array of strings.')
  }
  if (!Array.isArray(parsed) || parsed.some(notice => typeof notice !== 'string')) {
    throw new TypeError('NUXT_CENTER_SYSTEM_NOTICES must be a JSON array of strings.')
  }
  return parsed.filter((notice): notice is string => notice.length > 0)
}

function loadMacroDrops(value: string | undefined): CenterTcpServerOptions['macroDrops'] {
  if (value === undefined || value === '') return []
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new TypeError('NUXT_CENTER_MACRO_DROPS must be a JSON array of {id,time,count}.')
  }
  if (!Array.isArray(parsed)) throw new TypeError('NUXT_CENTER_MACRO_DROPS must be a JSON array of {id,time,count}.')
  return parsed.map((entry, index) => {
    if (
      !entry
      || typeof entry !== 'object'
      || Array.isArray(entry)
      || !Number.isSafeInteger(entry.id)
      || !Number.isSafeInteger(entry.time)
      || !Number.isSafeInteger(entry.count)
    ) {
      throw new TypeError(`NUXT_CENTER_MACRO_DROPS[${index}] must have integer id, time, and count fields.`)
    }
    return { id: entry.id as number, time: entry.time as number, count: entry.count as number }
  })
}

const host = process.env.NUXT_CENTER_TCP_HOST || '127.0.0.1'
const port = parsePort(process.env.NUXT_CENTER_TCP_PORT)
const catalogPort = parsePort(process.env.NUXT_CENTER_TCP_CATALOG_PORT ?? '9203')
const loginLapseIntervalMinutes = parsePositiveInteger(
  process.env.NUXT_CENTER_LOGIN_LAPSE_INTERVAL_MINUTES,
  1,
  'NUXT_CENTER_LOGIN_LAPSE_INTERVAL_MINUTES',
)
const systemNoticeIntervalMinutes = parsePositiveInteger(
  process.env.NUXT_CENTER_SYSTEM_NOTICE_INTERVAL_MINUTES,
  2,
  'NUXT_CENTER_SYSTEM_NOTICE_INTERVAL_MINUTES',
)
const systemNotices = loadSystemNotices(process.env.NUXT_CENTER_SYSTEM_NOTICES)
const macroDrops = loadMacroDrops(process.env.NUXT_CENTER_MACRO_DROPS)
const aasState = parseBoolean(process.env.NUXT_CENTER_AAS_ENABLED, false, 'NUXT_CENTER_AAS_ENABLED')
const dailyAwardState = parseBoolean(process.env.NUXT_CENTER_DAILY_AWARD_ENABLED, true, 'NUXT_CENTER_DAILY_AWARD_ENABLED')
const configuredServers = loadServers(process.env.NUXT_CENTER_TCP_SERVERS)
const database = openDatabase(process.env.NUXT_DB_PATH || '.data/ddtank.sqlite')
const savedConfig = loadCenterRuntimeConfig(database, { aasState, dailyAwardState })
const {
  server,
  registry,
  players,
  syncMacroDrops,
  kickPlayer,
  getConfigState,
  updateConfigState,
  updateAasState,
  activePlayer,
  chargeMoney,
  mailNotice,
  kitoffUser,
  experienceRateUpdate,
  noticeServerUpdate,
  systemNotice,
  reload,
  reloadServerList,
} = createCenterTcpServer({
  host,
  port,
  servers: configuredServers.map(({ secret: _secret, ...definition }) => definition),
  credentials: configuredServers.map(({ id, name, secret }) => ({
    serverId: id,
    serverName: name,
    secret,
  })),
  aasState: savedConfig.aasState,
  dailyAwardState: savedConfig.dailyAwardState,
  macroDrops,
  persistConfigState: (type, state) => saveCenterRuntimeConfig(database, type, state),
  onClientError: (error) => {
    console.error(`Center TCP peer error: ${error.message}`)
  },
})

function invokeCenterOperation(value: Record<string, unknown>): CenterOperationResult | null {
  if (typeof value.operation !== 'string') throw new TypeError('operation is required.')
  const int = (key: string): number => {
    const item = value[key]
    if (!Number.isSafeInteger(item)) throw new TypeError(`${key} must be an integer.`)
    return item as number
  }
  const string = (key: string): string => {
    const item = value[key]
    if (typeof item !== 'string') throw new TypeError(`${key} must be a string.`)
    return item
  }
  const boolean = (key: string): boolean => {
    const item = value[key]
    if (typeof item !== 'boolean') throw new TypeError(`${key} must be boolean.`)
    return item
  }

  switch (value.operation) {
    case 'AASGetState': return { result: getConfigState(1) }
    case 'AASUpdateState':
      return { result: updateAasState(boolean('state')) }
    case 'ActivePlayer': return { result: activePlayer(boolean('isActive')) }
    case 'CreatePlayer': {
      const id = int('id')
      const previousServerId = players.createPlayer({
        id,
        name: string('name'),
        password: string('password'),
        isFirst: boolean('isFirst'),
      })
      if (previousServerId !== null) kickPlayer(previousServerId, id)
      return { result: true }
    }
    case 'ChargeMoney': return { result: chargeMoney(int('userID'), string('chargeID')) }
    case 'ExperienceRateUpdate': return { result: experienceRateUpdate(int('serverId')) }
    case 'GetConfigState': return { result: getConfigState(int('type')) }
    case 'GetServerList': return { result: registry.getAll() }
    case 'KitoffUser': return { result: kitoffUser(int('playerID'), string('msg')) }
    case 'MailNotice': return { result: mailNotice(int('playerID')) }
    case 'NoticeServerUpdate': return { result: noticeServerUpdate(int('serverId'), int('type')) }
    case 'Reload': return { result: reload(string('type')) }
    case 'ReLoadServerList': return { result: reloadServerList() }
    case 'SystemNotice': return { result: systemNotice(string('msg')) }
    case 'UpdateConfigState': return { result: updateConfigState(int('type'), boolean('state')) }
    case 'ValidateLoginAndGetID': {
      const player = players.validateLoginAndGetId(string('name'), string('password'))
      const initialId = Number.isSafeInteger(value.userID) ? value.userID as number : 0
      const initialIsFirst = typeof value.isFirst === 'boolean' ? value.isFirst : false
      return {
        result: player !== null,
        outputs: {
          userID: player?.id ?? initialId,
          isFirst: player?.isFirst ?? initialIsFirst,
        },
      }
    }
    default: return null
  }
}

function soapResponse(operation: string, invocation: CenterOperationResult): string {
  const responseName = `${operation}Response`
  const resultName = `${operation}Result`
  let resultXml: string
  if (operation === 'GetServerList' && Array.isArray(invocation.result)) {
    const servers = invocation.result as CenterTcpServerOptions['servers'][number][]
    const serverXml = servers.map((server) => `<a:ServerData><a:Id>${server.id}</a:Id><a:Ip>${escapeXml(server.ip)}</a:Ip><a:LowestLevel>${server.lowestLevel}</a:LowestLevel><a:MustLevel>${server.mustLevel}</a:MustLevel><a:Name>${escapeXml(server.name)}</a:Name><a:Online>${(registry.get(server.id) as { online: number }).online}</a:Online><a:Port>${server.port}</a:Port><a:State>${(registry.get(server.id) as { state: number }).state}</a:State></a:ServerData>`).join('')
    resultXml = `<${resultName} xmlns:a="http://schemas.datacontract.org/2004/07/Center.Server">${serverXml}</${resultName}>`
  } else {
    resultXml = `<${resultName}>${escapeXml(invocation.result)}</${resultName}>`
  }
  const outputXml = Object.entries(invocation.outputs ?? {})
    .map(([name, value]) => `<${name}>${escapeXml(value)}</${name}>`)
    .join('')
  return `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><${responseName} xmlns="http://tempuri.org/">${resultXml}${outputXml}</${responseName}></s:Body></s:Envelope>`
}

function soapFault(message: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>s:Server</faultcode><faultstring>${escapeXml(message)}</faultstring></s:Fault></s:Body></s:Envelope>`
}

const activeSockets = new Set<Socket>()
const loginLapseTimer = setInterval(() => {
  const removed = players.expireUnloggedPlayers(loginLapseIntervalMinutes)
  if (removed > 0) console.info(`Center login lapse removed ${removed} unlogged player record(s).`)
}, loginLapseIntervalMinutes * 60_000)
loginLapseTimer.unref()
const systemNoticeTimer = setInterval(() => {
  if (systemNotices.length === 0) return
  const notice = systemNotices[Math.floor(Math.random() * systemNotices.length)]!
  systemNotice(notice)
}, systemNoticeIntervalMinutes * 60_000)
systemNoticeTimer.unref()
const macroDropTimer = setInterval(() => {
  macroDrops.advanceFiveMinutes()
  syncMacroDrops()
}, 5 * 60_000)
macroDropTimer.unref()
const catalogServer = createHttpServer((request, response) => {
  void (async () => {
    if (request.method === 'POST' && request.url?.split('?')[0] === '/CenterService/') {
      const chunks: Buffer[] = []
      let bodyBytes = 0
      for await (const chunk of request) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        bodyBytes += buffer.length
        if (bodyBytes > 65536) {
          response.writeHead(413, { 'content-type': 'text/xml; charset=utf-8' })
          response.end(soapFault('SOAP request exceeds the configured size limit.'))
          return
        }
        chunks.push(buffer)
      }

      try {
        const soap = parseSoapOperation(Buffer.concat(chunks).toString('utf8'), request.headers.soapaction)
        const value: Record<string, unknown> = { operation: soap.operation }
        const integerFields = new Set(['id', 'userID', 'playerID', 'serverId', 'type'])
        const booleanFields = new Set(['isFirst', 'isActive', 'state'])
        for (const [name, raw] of Object.entries(soap.args)) {
          if (integerFields.has(name)) value[name] = soapInteger(raw, name)
          else if (booleanFields.has(name)) value[name] = soapBoolean(raw, name)
          else value[name] = raw
        }
        const invocation = invokeCenterOperation(value)
        if (!invocation) {
          response.writeHead(500, { 'content-type': 'text/xml; charset=utf-8' })
          response.end(soapFault(`Unsupported CenterService operation ${soap.operation}.`))
          return
        }
        response.writeHead(200, { 'content-type': 'text/xml; charset=utf-8' })
        response.end(soapResponse(soap.operation, invocation))
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        response.writeHead(500, { 'content-type': 'text/xml; charset=utf-8' })
        response.end(soapFault(message))
      }
      return
    }

    if (request.method === 'GET' && request.url === '/internal/servers') {
      response.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      })
      response.end(JSON.stringify(registry.getAll()))
      return
    }

    if (request.method === 'GET' && request.url?.startsWith('/internal/config/state?type=')) {
      const type = Number(new URL(request.url, 'http://127.0.0.1').searchParams.get('type'))
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      response.end(JSON.stringify({ state: getConfigState(type) }))
      return
    }

    if (request.method === 'POST' && (
      request.url === '/internal/players/create'
      || request.url === '/internal/players/validate'
      || request.url === '/internal/config/update'
      || request.url === '/internal/config/aas'
      || request.url === '/internal/wcf'
    )) {
      const chunks: Buffer[] = []
      let bodyBytes = 0
      for await (const chunk of request) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        bodyBytes += buffer.length
        if (bodyBytes > 4096) {
          response.writeHead(413, { 'content-type': 'application/json; charset=utf-8' })
          response.end('{"error":"request body too large"}')
          return
        }
        chunks.push(buffer)
      }

      let input: unknown
      try {
        input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
        response.end('{"error":"invalid JSON"}')
        return
      }
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
        response.end('{"error":"request must be a JSON object"}')
        return
      }
      const value = input as Record<string, unknown>

      if (request.url === '/internal/wcf') {
        const invocation = invokeCenterOperation(value)
        if (!invocation) {
            response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
            response.end('{"error":"unsupported CenterService operation"}')
            return
        }
        response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        response.end(JSON.stringify(invocation))
        return
      }

      if (request.url === '/internal/config/update' || request.url === '/internal/config/aas') {
        if (!Number.isSafeInteger(value.type) || typeof value.state !== 'boolean') {
          response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
          response.end('{"error":"invalid config state fields"}')
          return
        }
        const updated = request.url === '/internal/config/aas'
          ? (value.type === 1 ? updateAasState(value.state) : false)
          : updateConfigState(value.type as number, value.state)
        response.writeHead(updated ? 200 : 400, { 'content-type': 'application/json; charset=utf-8' })
        response.end(JSON.stringify({ ok: updated }))
        return
      }

      if (request.url === '/internal/players/create') {
        if (
          !Number.isSafeInteger(value.id)
          || typeof value.name !== 'string'
          || !value.name
          || typeof value.password !== 'string'
          || typeof value.isFirst !== 'boolean'
        ) {
          response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
          response.end('{"error":"invalid player fields"}')
          return
        }
        const previousServerId = players.createPlayer({
          id: value.id as number,
          name: value.name,
          password: value.password,
          isFirst: value.isFirst,
        })
        if (previousServerId !== null) kickPlayer(previousServerId, value.id as number)
        response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        response.end('{"ok":true}')
        return
      }

      if (typeof value.name !== 'string' || typeof value.password !== 'string') {
        response.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
        response.end('{"error":"invalid credentials"}')
        return
      }
      const player = players.validateLoginAndGetId(value.name, value.password)
      response.writeHead(player ? 200 : 404, { 'content-type': 'application/json; charset=utf-8' })
      response.end(JSON.stringify(player ? { ok: true, playerId: player.id, isFirst: player.isFirst } : { ok: false }))
      return
    }

    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    response.end('Not Found')
  })().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`Center catalog request failed: ${message}`)
    if (!response.headersSent) response.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
    response.end('{"error":"Center request failed"}')
  })
})

server.on('connection', (socket) => {
  activeSockets.add(socket)
  socket.once('close', () => activeSockets.delete(socket))
})

server.once('listening', () => {
  console.info(`Center TCP listener active on ${host}:${port}.`)
})
catalogServer.listen(catalogPort, '127.0.0.1', () => {
  console.info(`Center server catalog available on 127.0.0.1:${catalogPort}.`)
})
server.on('error', (error) => {
  console.error(`Center TCP listener failed: ${error.message}`)
  process.exitCode = 1
})
catalogServer.on('error', (error) => {
  console.error(`Center server catalog failed: ${error.message}`)
  process.exitCode = 1
  server.close()
})

let shuttingDown = false
function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return
  shuttingDown = true
  console.info(`Center TCP listener received ${signal}; closing.`)
  const forceCloseTimer = setTimeout(() => {
    console.warn(`Center TCP shutdown deadline reached; closing ${activeSockets.size} remaining peer connection(s).`)
    for (const socket of activeSockets) socket.destroy()
    catalogServer.closeAllConnections()
  }, 10_000)

  let pendingCloseCallbacks = 2
  const finishShutdown = (error?: Error) => {
    if (error) {
      console.error(`Center listener shutdown failed: ${error.message}`)
      process.exitCode = 1
    }
    pendingCloseCallbacks--
    if (pendingCloseCallbacks === 0) {
      clearTimeout(forceCloseTimer)
      database.close()
      clearInterval(loginLapseTimer)
      clearInterval(systemNoticeTimer)
      clearInterval(macroDropTimer)
      console.info('Center runtime stopped.')
    }
  }

  catalogServer.close(finishShutdown)
  server.close((error) => {
    if (error) {
      finishShutdown(error)
    } else {
      finishShutdown()
    }
  })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
