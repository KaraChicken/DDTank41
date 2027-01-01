import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  readFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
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
    const path = relative(sourceDirectory, sourcePath).split(sep).join('/')
    if (!path) return true
    if (path === 'config.xml' || path === 'config.xml.bak') return false
    return !path.split('/').some((segment) => segment.endsWith('.bak'))
  },
})

function readUiXmlEntries(buffer) {
  const lowerBound = Math.max(0, buffer.length - 22 - 0xffff)
  let endOffset = -1
  for (let offset = buffer.length - 22; offset >= lowerBound; offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      endOffset = offset
      break
    }
  }
  if (endOffset < 0) throw new Error('UI XML ZIP end-of-central-directory record not found.')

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

    if (name.endsWith('/') || !name.toLowerCase().endsWith('.xml') || name.toLowerCase().endsWith('.bak')) continue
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

function listSwfFiles(directory, prefix = '') {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name)
    const path = prefix ? prefix + '/' + entry.name : entry.name
    if (entry.isDirectory()) files.push(...listSwfFiles(absolute, path))
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.swf')) files.push(path)
  }
  return files
}

function materializeReferencedUiSwfs() {
  const archivePath = join(destinationDirectory, 'ui', 'vietnam', 'xml', 'xml.png')
  const references = new Set()
  for (const entry of readUiXmlEntries(readFileSync(archivePath))) {
    for (const match of entry.text.matchAll(/\\bsource\\s*=\\s*["']([^"']+\\.swf)["']/gi)) {
      references.add(match[1].replaceAll('\\\\', '/').replace(/^\\/+/, ''))
    }
  }

  const allSwfs = listSwfFiles(destinationDirectory)
  const byBasename = new Map()
  for (const path of allSwfs) {
    const basename = path.split('/').pop().toLowerCase()
    const matches = byBasename.get(basename) || []
    matches.push(path)
    byBasename.set(basename, matches)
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
    const matches = (byBasename.get(basename) || []).filter((path) => path.toLowerCase().includes('/swf/'))
    if (matches.length === 0) {
      unresolved.push(source)
      continue
    }

    const first = join(destinationDirectory, ...matches[0].split('/'))
    const firstBytes = readFileSync(first)
    const identical = matches.every((path) => readFileSync(join(destinationDirectory, ...path.split('/'))).equals(firstBytes))
    if (!identical) {
      unresolved.push(source + ' (multiple same-name files differ: ' + matches.join(', ') + ')')
      continue
    }

    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(first, target)
    copied++
    console.log('Resolved same-name UI SWF: ' + matches[0] + ' -> ' + source)
  }

  console.log('Materialized ' + copied + ' same-name UI SWF path copies; unresolved references: ' + unresolved.length)
  for (const source of unresolved) {
    console.warn('Unresolved UI SWF (no unambiguous same-name file in this repository): ' + source)
  }
}

materializeReferencedUiSwfs()

for (const asset of ['Loading.swf', 'DDT_Loading.swf', 'Launcher.swf', 'ui/vietnam/xml/xml.png']) {
  if (!existsSync(join(destinationDirectory, asset))) {
    throw new Error('Required original Flash asset was not copied: ' + asset)
  }
}

function countFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).reduce((count, entry) => {
    const path = join(directory, entry.name)
    return count + (entry.isDirectory() ? countFiles(path) : 1)
  }, 0)
}

console.log(`Copied ${countFiles(destinationDirectory)} original Flash assets to Nuxt/public/flash (runtime config.xml excluded).`)
