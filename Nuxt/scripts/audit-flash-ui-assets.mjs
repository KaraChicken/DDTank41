import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const repositoryRoot = resolve(scriptDirectory, '..', '..')
const sourceFlashRoot = resolve(repositoryRoot, 'Source Flash', 'FlashSV1')
const runtimeFlashRoot = resolve(scriptDirectory, '..', 'public', 'flash')
const flashRoot = existsSync(runtimeFlashRoot) ? runtimeFlashRoot : sourceFlashRoot
const archivePath = join(flashRoot, 'ui', 'vietnam', 'xml', 'xml.png')
const archive = readFileSync(archivePath)
const vietnamSwfDirectory = join(flashRoot, 'ui', 'vietnam', 'swf')
const vietnamSwfNames = new Map(
  readdirSync(vietnamSwfDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => [entry.name.toLowerCase(), entry.name]),
)

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function findEndOfCentralDirectory(buffer) {
  const lowerBound = Math.max(0, buffer.length - 22 - 0xffff)
  for (let offset = buffer.length - 22; offset >= lowerBound; offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) return offset
  }
  throw new Error('ZIP end-of-central-directory record not found.')
}

function readZipEntries(buffer) {
  const endOffset = findEndOfCentralDirectory(buffer)
  const entryCount = buffer.readUInt16LE(endOffset + 10)
  let offset = buffer.readUInt32LE(endOffset + 16)
  const entries = []

  for (let index = 0; index < entryCount; index++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('Invalid ZIP central-directory entry at offset ' + offset + '.')
    }

    const method = buffer.readUInt16LE(offset + 10)
    const expectedCrc = buffer.readUInt32LE(offset + 16)
    const compressedSize = buffer.readUInt32LE(offset + 20)
    const uncompressedSize = buffer.readUInt32LE(offset + 24)
    const nameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    const localHeaderOffset = buffer.readUInt32LE(offset + 42)
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength)

    offset += 46 + nameLength + extraLength + commentLength
    if (name.endsWith('/')) continue

    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Invalid ZIP local header for ' + name + '.')
    }

    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26)
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28)
    const dataOffset = localHeaderOffset + 30 + localNameLength + localExtraLength
    const compressed = buffer.subarray(dataOffset, dataOffset + compressedSize)
    let data

    if (method === 0) data = compressed
    else if (method === 8) data = inflateRawSync(compressed)
    else throw new Error('Unsupported ZIP compression method ' + method + ' in ' + name + '.')

    if (data.length !== uncompressedSize || crc32(data) !== expectedCrc) {
      throw new Error('ZIP integrity check failed for ' + name + '.')
    }

    entries.push({ name, data, text: data.toString('utf8') })
  }

  return entries
}

function resolveAssetPath(source) {
  const normalized = source.replaceAll('\\', '/').replace(/^\/+/, '')
  const candidate = resolve(flashRoot, ...normalized.split('/'))
  if (candidate !== flashRoot && !candidate.startsWith(flashRoot + sep)) {
    return { exists: false, unsafe: true }
  }
  return { exists: existsSync(candidate), path: candidate }
}

function findVietnamCandidate(source) {
  const match = source.match(/^ui\/[^/]+\/swf\/(.+)$/i)
  if (!match) return null
  const actualName = vietnamSwfNames.get(match[1].split('/').pop().toLowerCase())
  return actualName ? 'ui/vietnam/swf/' + actualName : null
}

function extractMethodBody(source, marker) {
  const start = source.indexOf(marker)
  if (start < 0) return ''
  const open = source.indexOf('{', start)
  if (open < 0) return ''
  let depth = 0
  for (let index = open; index < source.length; index++) {
    if (source[index] === '{') depth++
    else if (source[index] === '}' && --depth === 0) return source.slice(open + 1, index)
  }
  throw new Error('Unclosed method body for ' + marker + '.')
}

function extractModuleConstants(source) {
  const constants = new Map()
  for (const match of source.matchAll(/public\s+static\s+const\s+(\w+):String\s*=\s*["']([^"']+)["']/g)) {
    constants.set(match[1], match[2])
  }
  return constants
}

function extractModules(methodBody, constants, referencesByXml) {
  const modules = []
  const seen = new Set()
  const pattern = /(?:this\.addUIModlue|UIModuleLoader\.Instance\.addUIModlue)\(UIModuleTypes\.(\w+)\)/g

  for (const match of methodBody.matchAll(pattern)) {
    const constant = match[1]
    if (seen.has(constant)) continue
    seen.add(constant)
    const name = constants.get(constant) || null
    const xmlName = name ? name.toLowerCase() + '.xml' : null
    const reference = xmlName ? referencesByXml.get(xmlName) : null
    modules.push({
      constant,
      module: name,
      xml: reference?.xml || null,
      source: reference?.source || null,
      exists: reference?.exists ?? false,
      candidatePath: reference?.candidatePath || null,
    })
  }

  return modules
}

const entries = readZipEntries(archive)
const activeXmlEntries = entries.filter((entry) => entry.name.toLowerCase().endsWith('.xml') && !entry.name.toLowerCase().endsWith('.bak'))
const backupEntries = entries.filter((entry) => entry.name.toLowerCase().endsWith('.bak'))
const references = []

for (const entry of activeXmlEntries) {
  for (const match of entry.text.matchAll(/\bsource\s*=\s*["']([^"']+)["']/gi)) {
    const source = match[1]
    const exact = resolveAssetPath(source)
    references.push({
      xml: entry.name,
      source,
      exists: exact.exists,
      unsafe: Boolean(exact.unsafe),
      candidatePath: !exact.exists && !exact.unsafe ? findVietnamCandidate(source) : null,
    })
  }
}

const referencesByXml = new Map(references.map((reference) => [reference.xml.toLowerCase(), reference]))
const folderCounts = {}
for (const reference of references) {
  const folder = reference.source.split('/').slice(0, 2).join('/')
  folderCounts[folder] = (folderCounts[folder] || 0) + 1
}

const missing = references.filter((reference) => !reference.exists)
const moduleTypesSource = readFileSync(join(repositoryRoot, 'Source Flash', 'src', 'ddt', 'data', 'UIModuleTypes.as'), 'utf8')
const startupSource = readFileSync(join(repositoryRoot, 'Source Flash', 'src', 'ddt', 'loader', 'StartupResourceLoader.as'), 'utf8')
const moduleConstants = extractModuleConstants(moduleTypesSource)
const startupModules = extractModules(extractMethodBody(startupSource, 'private function loadUIModule()'), moduleConstants, referencesByXml)
const deferredModules = extractModules(extractMethodBody(startupSource, 'public function addNotStartupNeededResource()'), moduleConstants, referencesByXml)

const report = {
  archive: relative(repositoryRoot, archivePath).split(sep).join('/'),
  archiveEntries: entries.length,
  activeXmlEntries: activeXmlEntries.length,
  backupEntries: backupEntries.length,
  activeSourceReferences: references.length,
  sourceFolderCounts: folderCounts,
  exactPathMatches: references.length - missing.length,
  exactPathMissing: missing.length,
  candidateVietnamAssetMatches: missing.filter((reference) => reference.candidatePath).length,
  runtimeResolvableReferences: references.filter((reference) => reference.exists || reference.candidatePath).length,
  runtimeUnresolvedReferences: missing.filter((reference) => !reference.candidatePath).length,
  unresolved: missing.filter((reference) => !reference.candidatePath).length,
  startupModuleCount: startupModules.length,
  startupModules,
  deferredModuleCount: deferredModules.length,
  deferredModules,
  missingReferences: missing,
}

console.log(JSON.stringify(report, null, 2))

if (process.argv.includes('--strict') && report.runtimeUnresolvedReferences > 0) {
  process.exitCode = 1
}
