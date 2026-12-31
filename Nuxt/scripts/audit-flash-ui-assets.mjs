import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const repositoryRoot = resolve(scriptDirectory, '..', '..')
const flashRoot = resolve(repositoryRoot, 'Source Flash', 'FlashSV1')
const archivePath = join(flashRoot, 'ui', 'vietnam', 'xml', 'xml.png')
const archive = readFileSync(archivePath)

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

    entries.push({ name, data })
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

const entries = readZipEntries(archive)
const activeXmlEntries = entries.filter((entry) => entry.name.toLowerCase().endsWith('.xml') && !entry.name.toLowerCase().endsWith('.bak'))
const backupEntries = entries.filter((entry) => entry.name.toLowerCase().endsWith('.bak'))
const references = []

for (const entry of activeXmlEntries) {
  const xml = entry.data.toString('utf8')
  for (const match of xml.matchAll(/\bsource\s*=\s*["']([^"']+)["']/gi)) {
    const source = match[1]
    const exact = resolveAssetPath(source)
    let suggestedPath = null

    if (!exact.exists && !exact.unsafe) {
      const languageAsset = source.match(/^ui\/(?:spain|zh_cn)\/swf\/(.+)$/i)
      if (languageAsset) {
        const alternative = resolveAssetPath('ui/vietnam/swf/' + languageAsset[1])
        if (alternative.exists) suggestedPath = relative(flashRoot, alternative.path).split(sep).join('/')
      }

      if (!suggestedPath && source.toLowerCase().endsWith('.swf')) {
        const rootAlternative = resolveAssetPath(source.split('/').pop())
        if (rootAlternative.exists) suggestedPath = relative(flashRoot, rootAlternative.path).split(sep).join('/')
      }
    }

    references.push({
      xml: entry.name,
      source,
      exists: exact.exists,
      unsafe: Boolean(exact.unsafe),
      suggestedPath,
    })
  }
}

const folderCounts = {}
for (const reference of references) {
  const folder = reference.source.split('/').slice(0, 2).join('/')
  folderCounts[folder] = (folderCounts[folder] || 0) + 1
}

const missing = references.filter((reference) => !reference.exists)
const report = {
  archive: relative(repositoryRoot, archivePath).split(sep).join('/'),
  archiveEntries: entries.length,
  activeXmlEntries: activeXmlEntries.length,
  backupEntries: backupEntries.length,
  activeSourceReferences: references.length,
  sourceFolderCounts: folderCounts,
  exactPathMatches: references.length - missing.length,
  exactPathMissing: missing.length,
  repairableByExistingAsset: missing.filter((reference) => reference.suggestedPath).length,
  unresolved: missing.filter((reference) => !reference.suggestedPath).length,
  missingReferences: missing,
}

console.log(JSON.stringify(report, null, 2))

if (process.argv.includes('--strict') && missing.length > 0) {
  process.exitCode = 1
}
