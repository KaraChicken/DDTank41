import sax from 'sax'

export interface LegacyCenterServer {
  id: number
  ip: string
  lowestLevel: number
  mustLevel: number
  name: string
  online: number
  port: number
  state: number
}

const fields = new Set<keyof LegacyCenterServer>([
  'id', 'ip', 'lowestLevel', 'mustLevel', 'name', 'online', 'port', 'state',
])

function localName(name: string): string {
  const separator = name.lastIndexOf(':')
  return separator >= 0 ? name.slice(separator + 1) : name
}

function fieldName(name: string): string {
  return name.length > 0 ? name[0]!.toLowerCase() + name.slice(1) : name
}

function validateLegacyCenterServer(server: LegacyCenterServer, index: number): LegacyCenterServer {
  const label = `Center server entry ${index}`
  if (!Number.isSafeInteger(server.id) || server.id <= 0 || server.id > 2_147_483_647) {
    throw new Error(`${label} has an invalid ID.`)
  }
  if (typeof server.name !== 'string' || !server.name.trim() || server.name.length > 128) {
    throw new Error(`${label} has an invalid name.`)
  }
  if (typeof server.ip !== 'string' || !server.ip.trim() || server.ip.length > 255) {
    throw new Error(`${label} has an invalid IP address.`)
  }
  if (!Number.isSafeInteger(server.port) || server.port < 70 || server.port > 65_604) {
    throw new Error(`${label} has an invalid Center port; expected a game port offset by 69.`)
  }
  if (!Number.isSafeInteger(server.lowestLevel) || server.lowestLevel < 0 || server.lowestLevel > 2_147_483_647
    || !Number.isSafeInteger(server.mustLevel) || server.mustLevel < 0 || server.mustLevel > 2_147_483_647) {
    throw new Error(`${label} has invalid level limits.`)
  }
  if (!Number.isSafeInteger(server.online) || server.online < 0 || server.online > 2_147_483_647) {
    throw new Error(`${label} has an invalid online player count.`)
  }
  if (!Number.isSafeInteger(server.state) || server.state < -2_147_483_648 || server.state > 2_147_483_647) {
    throw new Error(`${label} has an invalid state.`)
  }
  return server
}

function validateLegacyCenterServerCatalog(servers: readonly LegacyCenterServer[]): LegacyCenterServer[] {
  const ids = new Set<number>()
  return servers.map((server, index) => {
    const validated = validateLegacyCenterServer(server, index)
    if (ids.has(validated.id)) throw new Error(`Center server catalog contains duplicate server ID ${validated.id}.`)
    ids.add(validated.id)
    return { ...validated, name: validated.name.trim(), ip: validated.ip.trim() }
  })
}

export function parseCenterServerList(xml: string): LegacyCenterServer[] {
  const servers: LegacyCenterServer[] = []
  let current: Partial<LegacyCenterServer> | null = null
  let activeField: keyof LegacyCenterServer | null = null
  let text = ''
  const xmlParser = sax.parser(true, { trim: true })

  xmlParser.onopentag = (tag) => {
    const name = localName(tag.name)
    if (name === 'ServerData') {
      current = {}
      return
    }
    const field = fieldName(name) as keyof LegacyCenterServer
    if (current && fields.has(field)) {
      activeField = field
      text = ''
    }
  }

  xmlParser.ontext = (value) => {
    if (activeField) text += value
  }

  xmlParser.onclosetag = (rawName) => {
    const name = localName(rawName)
    if (current && activeField === fieldName(name)) {
      const value = text.trim()
      if (activeField === 'name' || activeField === 'ip') {
        current[activeField] = value
      } else {
        const numericValue = Number(value)
        if (!Number.isSafeInteger(numericValue)) {
          throw new Error(`CenterService returned a non-integer ${activeField}.`)
        }
        current[activeField] = numericValue
      }
      activeField = null
      text = ''
      return
    }

    if (name === 'ServerData' && current) {
      const server = current
      for (const field of fields) {
        if (server[field] === undefined) throw new Error(`CenterService omitted ServerData.${field}.`)
      }
      servers.push(server as LegacyCenterServer)
      current = null
      activeField = null
      text = ''
    }
  }

  xmlParser.write(xml).close()
  if (!xml.includes('GetServerListResponse')) {
    throw new Error('CenterService returned an unexpected SOAP response.')
  }
  return validateLegacyCenterServerCatalog(servers)
}

export async function getLiveCenterServerList(endpoint: string): Promise<LegacyCenterServer[]> {
  const url = new URL(endpoint)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('CenterService endpoint must use HTTP or HTTPS.')
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'text/xml; charset=utf-8',
      soapaction: '"http://tempuri.org/ICenterService/GetServerList"',
    },
    body: `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tem="http://tempuri.org/">
  <soap:Body><tem:GetServerList /></soap:Body>
</soap:Envelope>`,
    signal: AbortSignal.timeout(5000),
  })
  const body = await response.text()
  if (!response.ok) throw new Error(`CenterService HTTP ${response.status}.`)
  return parseCenterServerList(body)
}

export async function getNodeCenterServerList(endpoint: string): Promise<LegacyCenterServer[]> {
  const url = new URL(endpoint)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Node Center catalog endpoint must use HTTP or HTTPS.')
  }

  const response = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Node Center catalog HTTP ${response.status}.`)
  const payload: unknown = await response.json()
  if (!Array.isArray(payload)) throw new Error('Node Center catalog must return a JSON array.')

  const servers = payload.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Node Center catalog entry ${index} must be an object.`)
    }
    const value = entry as Record<string, unknown>
    if (
      !Number.isSafeInteger(value.id)
      || typeof value.ip !== 'string'
      || !Number.isSafeInteger(value.lowestLevel)
      || !Number.isSafeInteger(value.mustLevel)
      || typeof value.name !== 'string'
      || !Number.isSafeInteger(value.online)
      || !Number.isSafeInteger(value.port)
      || !Number.isSafeInteger(value.state)
    ) {
      throw new Error(`Node Center catalog entry ${index} has invalid fields.`)
    }
    return {
      id: value.id as number,
      ip: value.ip,
      lowestLevel: value.lowestLevel as number,
      mustLevel: value.mustLevel as number,
      name: value.name,
      online: value.online as number,
      port: value.port as number,
      state: value.state as number,
    }
  })
  return validateLegacyCenterServerCatalog(servers)
}

function escapeXmlAttribute(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  })[character]!)
}

export function createLegacyServerListXml(servers: LegacyCenterServer[]): string {
  const visibleServers = servers.filter(server => server.state !== -1)
  const total = visibleServers.reduce((sum, server) => sum + server.online, 0)
  const items = visibleServers.map(server => {
    const attributes: Record<string, string | number> = {
      ID: server.id,
      Name: server.name,
      IP: server.ip,
      Port: server.port - 69,
      State: server.state,
      MustLevel: server.mustLevel,
      LowestLevel: server.lowestLevel,
      Online: server.online,
      Remark: '',
    }
    const encoded = Object.entries(attributes)
      .map(([name, value]) => `${name}="${escapeXmlAttribute(String(value))}"`)
      .join(' ')
    return `<Item ${encoded} />`
  }).join('')

  return `<Result value="true" message="Success!" total="${total}">${items}</Result>`
}

export function createLegacyServerListFailureXml(): string {
  return '<Result value="false" message="Fail!" total="0" />'
}
