import { readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const repositoryRoot = resolve(scriptDirectory, '..', '..')
const flashRoot = join(repositoryRoot, 'Source Flash', 'FlashSV1')

function readSignedBits(buffer, bitState, count) {
  let value = 0
  for (let index = 0; index < count; index++) {
    value = (value << 1) | ((buffer[bitState.offset >> 3] >> (7 - (bitState.offset & 7))) & 1)
    bitState.offset++
  }
  const sign = 1 << (count - 1)
  return (value & sign) ? value - (1 << count) : value
}

function inspectSwf(relativePath) {
  const absolutePath = join(flashRoot, relativePath)
  const raw = readFileSync(absolutePath)
  const signature = raw.toString('ascii', 0, 3)
  const version = raw[3]
  const declaredLength = raw.readUInt32LE(4)

  if (signature === 'ZWS') {
    return {
      file: relativePath,
      signature,
      version,
      declaredLength,
      compressedLength: raw.length >= 12 ? raw.readUInt32LE(8) : null,
      lzmaProperties: raw.length >= 17 ? Array.from(raw.subarray(12, 17)) : null,
      parsed: false,
      note: 'ZWS/LZMA decompression is not implemented in this inventory script.',
    }
  }

  let swf
  let compression
  if (signature === 'FWS') {
    swf = raw
    compression = 'none'
  } else if (signature === 'CWS') {
    const body = inflateSync(raw.subarray(8))
    swf = Buffer.concat([Buffer.from([0x46, 0x57, 0x53, version]), raw.subarray(4, 8), body])
    compression = 'zlib'
  } else {
    throw new Error('Unsupported SWF signature ' + signature + ' in ' + relativePath)
  }

  const nbits = swf[8] >> 3
  const bitState = { offset: 8 * 8 + 5 }
  const xmin = readSignedBits(swf, bitState, nbits)
  const xmax = readSignedBits(swf, bitState, nbits)
  const ymin = readSignedBits(swf, bitState, nbits)
  const ymax = readSignedBits(swf, bitState, nbits)
  const rectBytes = Math.ceil((5 + 4 * nbits) / 8)
  const frameHeaderOffset = 8 + rectBytes
  const frameRate = swf.readUInt16LE(frameHeaderOffset) / 256
  const frameCount = swf.readUInt16LE(frameHeaderOffset + 2)
  let offset = frameHeaderOffset + 4
  const tagCounts = {}
  const symbolClasses = []
  const exportedAssets = []
  const definedSprites = []
  const doAbcNames = []
  let fileAttributes = null

  while (offset + 2 <= swf.length) {
    const header = swf.readUInt16LE(offset)
    offset += 2
    const code = header >> 6
    let length = header & 0x3f
    if (length === 0x3f) {
      length = swf.readUInt32LE(offset)
      offset += 4
    }
    if (offset + length > swf.length) throw new Error('SWF tag exceeds file bounds in ' + relativePath)

    tagCounts[code] = (tagCounts[code] || 0) + 1
    if (code === 69 && length >= 4) fileAttributes = swf[offset]
    if (code === 39 && length >= 4) {
      definedSprites.push(swf.readUInt16LE(offset))
    }
    if (code === 56 && length >= 2) {
      let cursor = offset
      const count = swf.readUInt16LE(cursor)
      cursor += 2
      for (let index = 0; index < count; index++) {
        const characterId = swf.readUInt16LE(cursor)
        cursor += 2
        const end = swf.indexOf(0, cursor)
        if (end < 0 || end >= offset + length) break
        const name = swf.toString('utf8', cursor, end)
        cursor = end + 1
        exportedAssets.push({ characterId, name })
      }
    }
    if (code === 76 && length >= 2) {
      let cursor = offset
      const count = swf.readUInt16LE(cursor)
      cursor += 2
      for (let index = 0; index < count; index++) {
        const characterId = swf.readUInt16LE(cursor)
        cursor += 2
        const end = swf.indexOf(0, cursor)
        if (end < 0 || end >= offset + length) break
        const className = swf.toString('utf8', cursor, end)
        cursor = end + 1
        symbolClasses.push({ characterId, className })
      }
    }
    if (code === 82 && length >= 5) {
      let cursor = offset + 4
      const end = swf.indexOf(0, cursor)
      if (end >= 0 && end < offset + length) doAbcNames.push(swf.toString('utf8', cursor, end))
    }

    offset += length
    if (code === 0) break
  }

  if (relativePath === 'ui/spain/swf/inviteFriends.swf') {
    const required = [
      'inviteFriends.inviteFriendsMainBg',
      'inviteFriends.inviteFriendsMainView.clip',
      'inviteFriends.inviteFriendsMainView.fb',
      'inviteFriendsMainView.rewardBntMc',
      'inviteFriendsMainView.rewardBnt',
      'inviteFriendsMainView.rewardBntOk',
      'inviteFriendsMainView.okBnt',
      'inviteFriendsMainView.okBnt2',
    ]
    const missing = required.filter((name) => !exportedAssets.some((asset) => asset.name === name))
    if (missing.length) throw new Error('inviteFriends.swf missing exports: ' + missing.join(', '))
    const rewardClip = exportedAssets.find((asset) => asset.name === 'inviteFriendsMainView.rewardBntMc')
    if (!definedSprites.includes(rewardClip.characterId)) {
      throw new Error('inviteFriendsMainView.rewardBntMc must be a DefineSprite/MovieClip.')
    }
  }

  const documentClass = symbolClasses.find((symbol) => symbol.characterId === 0)?.className || null
  const evidenceTerms = ['DDT_Loading.swf', 'config.xml', 'md5.xml', 'LoginSelectList.ashx', 'CreateLogin.aspx', 'NormalLuncher', 'ddt.DDT', 'StartupResourceLoader']
  const stringEvidence = [...swf.toString('latin1').matchAll(/[\x20-\x7e]{5,}/g)]
    .map((match) => match[0])
    .filter((value) => evidenceTerms.some((term) => value.includes(term)))
    .slice(0, 80)
  return {
    file: relativePath,
    signature,
    compression,
    version,
    declaredLength,
    actualUncompressedLength: swf.length,
    lengthMatches: swf.length === declaredLength,
    stage: {
      width: (xmax - xmin) / 20,
      height: (ymax - ymin) / 20,
    },
    frameRate,
    frameCount,
    usesActionScript3: fileAttributes === null ? null : Boolean(fileAttributes & 0x08),
    documentClass,
    doAbcCount: tagCounts[82] || 0,
    doAbcNames: doAbcNames.filter(Boolean),
    exportedAssets,
    definedSprites,
    stringEvidence,
    tagCounts,
  }
}

const files = [
  'Loading.swf',
  'DDT_Loading.swf',
  'Launcher.swf',
  'ui/vietnam/swf/core.swf',
  'ui/vietnam/swf/hall.swf',
  'ui/vietnam/swf/login.swf',
  'ui/vietnam/swf/game.swf',
  'ui/vietnam/swf/room.swf',
  'ui/spain/swf/inviteFriends.swf',
]

const results = files.map((file) => inspectSwf(file))
console.log(JSON.stringify({
  root: relative(repositoryRoot, flashRoot),
  inspected: results.length,
  swfs: results,
}, null, 2))
