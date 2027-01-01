import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'
import { inflateRawSync } from 'node:zlib'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const repositoryRoot = resolve(scriptDirectory, '..', '..')
const sourceDirectory = resolve(repositoryRoot, 'Source Flash', 'FlashSV1')
const destinationDirectory = resolve(scriptDirectory, '..', 'public', 'flash')

if (!existsSync(join(sourceDirectory, 'Loading.swf'))) {
  throw new Error(`Original Flash asset directory is missing or incomplete: ${sourceDirectory}`)
}

mkdirSync(dirname(destinationDirectory), { recursive: true })
rmSync(destinationDirectory, { recursive: true, force: true })

cpSync(sourceDirectory, destinationDirectory, {
  recursive: true,
  filter(sourcePath) {
    const relativePath = relative(sourceDirectory, sourcePath).split(sep).join('/')
    if (!relativePath) return true

    // The checked-in config.xml contains localhost development URLs.
    // The runtime config must be supplied separately through NUXT_GAME_CONFIG_URL.
    if (relativePath === 'config.xml' || relativePath === 'config.xml.bak') return false
    if (relativePath.split('/').some((segment) => segment.endsWith('.bak'))) return false
    return true
  },
})


// The runtime XML ZIP can reference another language directory (for example
// ui/spain/swf) even when this checkout only contains the matching module under
// ui/vietnam/swf. Materialize same-basename copies at the exact referenced path;
// never substitute a differently named SWF.
function readUiXmlEntries(zipPath) {
  const buffer = readFileSync(zipPath)
  const lowerBound = Math.max(0, buffer.length - 22 - 0xffff)
  let endOffset = -1
  for (let offset = buffer.length - 22; offset >= lowerBound; offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      endOffset = offset
      break
    }
  }
  if (endOffset < 0) throw new Error('UI XML ZIP end record not found.')

  const entryCount = buffer.readUInt16LE(endOffset + 10)
  let offset = buffer.readUInt32LE(endOffset + 16)
  const entries = []

  for (let index = 0; index < entryCount; index++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('Invalid UI XML ZIP directory entry.')
    }
    const method = buffer.readUInt16LE(offset + 10)
    const compressedSize = buffer.readUInt32LE(offset + 20)
    const nameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    const localHeaderOffset = buffer.readUInt32LE(offset + 42)
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength)
    offset += 46 + nameLength + extraLength + commentLength
    if (name.endsWith('/') || !name.toLowerCase().endsWith('.xml') || name.toLowerCase().endsWith('.bak')) continue

    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Invalid local ZIP header for ' + name)
    }
    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26)
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28)
    const dataOffset = localHeaderOffset + 30 + localNameLength + localExtraLength
    const compressed = buffer.subarray(dataOffset, dataOffset + compressedSize)
    const data = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed) : null
    if (!data) throw new Error('Unsupported UI XML ZIP compression method ' + method)
    entries.push({ name, text: data.toString('utf8') })
  }
  return entries
}

function listSwfFiles(directory, prefix = '') {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name)
    const relativePath = prefix ? prefix + '/' + entry.name : entry.name
    if (entry.isDirectory()) files.push(...listSwfFiles(absolute, relativePath))
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.swf')) files.push(relativePath)
  }
  return files
}

function materializeReferencedUiSwfs() {
  const archivePath = join(destinationDirectory, 'ui', 'vietnam', 'xml', 'xml.png')
  const vietnamDirectory = join(destinationDirectory, 'ui', 'vietnam', 'swf')
  const vietnamNames = new Map(
    readdirSync(vietnamDirectory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.swf'))
      .map((entry) => [entry.name.toLowerCase(), entry.name]),
  )
  const allSwfs = listSwfFiles(destinationDirectory)
  const references = new Set()
  for (const entry of readUiXmlEntries(archivePath)) {
    for (const match of entry.text.matchAll(/\bsource\s*=\s*["']([^"']+\.swf)["']/gi)) {
      references.add(match[1].replaceAll('\\', '/').replace(/^\/+/, ''))
    }
  }

  let copied = 0
  const unresolved = []
  for (const source of references) {
    const target = resolve(destinationDirectory, ...source.split('/'))
    if (target !== destinationDirectory && !target.startsWith(destinationDirectory + sep)) {
      throw new Error('Unsafe SWF source path in UI XML: ' + source)
    }
    if (existsSync(target)) continue

    const basename = source.split('/').pop().toLowerCase()
    const vietnamName = vietnamNames.get(basename)
    let candidate = vietnamName ? 'ui/vietnam/swf/' + vietnamName : null
    if (!candidate) {
      const matches = allSwfs.filter((file) => file.toLowerCase().split('/').pop() === basename && file.toLowerCase().includes('/swf/'))
      if (matches.length === 1) candidate = matches[0]
    }
    if (!candidate) {
      unresolved.push(source)
      continue
    }

    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(join(destinationDirectory, ...candidate.split('/')), target)
    copied++
    console.log('Resolved same-name UI SWF: ' + candidate + ' -> ' + source)
  }

  console.log('Materialized ' + copied + ' same-name UI SWF path copies; unresolved references: ' + unresolved.length)
  for (const source of unresolved) console.warn('Unresolved UI SWF (no same-name file in this repository): ' + source)
}

materializeReferencedUiSwfs()


function findZipEnd(buffer) {
  const lowerBound = Math.max(0, buffer.length - 22 - 0xffff)
  for (let offset = buffer.length - 22; offset >= lowerBound; offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) return offset
  }
  throw new Error('UI XML archive has no ZIP end-of-central-directory record.')
}

function readUiXmlEntries(buffer) {
  const endOffset = findZipEnd(buffer)
  const entryCount = buffer.readUInt16LE(endOffset + 10)
  let offset = buffer.readUInt32LE(endOffset + 16)
  const entries = []

  for (let index = 0; index < entryCount; index++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('Invalid UI XML ZIP central-directory entry.')
    }
    const method = buffer.readUInt16LE(offset + 10)
    const compressedSize = buffer.readUInt32LE(offset + 20)
    const nameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    const localHeaderOffset = buffer.readUInt32LE(offset + 42)
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength)
    offset += 46 + nameLength + extraLength + commentLength

    if (!name.toLowerCase().endsWith('.xml')) continue
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Invalid UI XML ZIP local header for ' + name + '.')
    }
    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26)
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28)
    const dataOffset = localHeaderOffset + 30 + localNameLength + localExtraLength
    const compressed = buffer.subarray(dataOffset, dataOffset + compressedSize)
    let data
    if (method === 0) data = compressed
    else if (method === 8) data = inflateRawSync(compressed)
    else throw new Error('Unsupported UI XML ZIP compression method ' + method + '.')
    entries.push({ name, text: data.toString('utf8') })
  }
  return entries
}

function createUiSourceAliases() {
  const archivePath = join(destinationDirectory, 'ui', 'vietnam', 'xml', 'xml.png')
  const vietnamDirectory = join(destinationDirectory, 'ui', 'vietnam', 'swf')
  const vietnamNames = new Map(
    readdirSync(vietnamDirectory, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith('.swf'))
      .map(entry => [entry.name.toLowerCase(), entry.name]),
  )
  const entries = readUiXmlEntries(readFileSync(archivePath))
  const aliases = []
  const unresolved = new Set()

  for (const entry of entries) {
    for (const match of entry.text.matchAll(/\bsource\s*=\s*["']([^"']+\.swf)["']/gi)) {
      const source = match[1].replaceAll('\\', '/').replace(/^\/+/, '')
      const targetPath = resolve(destinationDirectory, ...source.split('/'))
      if (targetPath !== destinationDirectory && !targetPath.startsWith(destinationDirectory + sep)) {
        throw new Error('Unsafe UI source path in ' + entry.name + ': ' + source)
      }
      if (existsSync(targetPath)) continue

      const basename = source.split('/').pop().toLowerCase()
      const actualName = vietnamNames.get(basename)
      if (!actualName) {
        unresolved.add(source)
        continue
      }

      const candidate = join(vietnamDirectory, actualName)
      mkdirSync(dirname(targetPath), { recursive: true })
      copyFileSync(candidate, targetPath)
      aliases.push({ source, candidate: relative(destinationDirectory, candidate).split(sep).join('/') })
    }
  }

  console.log('Created ' + aliases.length + ' exact-path UI SWF aliases from existing Vietnamese assets.')
  if (unresolved.size > 0) {
    console.warn('Unresolved UI SWF resources: ' + [...unresolved].sort().join(', '))
  }
}

createUiSourceAliases()

const requiredAssets = [
  'Loading.swf',
  'DDT_Loading.swf',
  'Launcher.swf',
  'ui/vietnam/xml/xml.png',
]
for (const asset of requiredAssets) {
  if (!existsSync(join(destinationDirectory, asset))) {
    throw new Error(`Required original Flash asset was not copied: ${asset}`)
  }
}

function countFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).reduce((count, entry) => {
    const path = join(directory, entry.name)
    return count + (entry.isDirectory() ? countFiles(path) : 1)
  }, 0)
}

console.log(`Copied ${countFiles(destinationDirectory)} original Flash assets to Nuxt/public/flash (runtime config.xml excluded).`)
