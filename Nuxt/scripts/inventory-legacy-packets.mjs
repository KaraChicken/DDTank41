import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const excluded = new Set(['.git', 'node_modules', 'bin', 'obj', '.nuxt', '.output'])
const packetFilePattern = /(?:ServerClient|LoginServerConnector|FightServerConnector|PacketProcessor)\.cs$/i
function walk(directory) {
  const files = []
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!excluded.has(entry.name)) files.push(...walk(path.join(directory, entry.name)))
    } else if (entry.isFile() && entry.name.endsWith('.cs')) files.push(path.join(directory, entry.name))
  }
  return files.sort()
}
function lineAt(source, offset) { return source.slice(0, offset).split(/\r?\n/).length }
function parseInteger(value) {
  const token = value.trim().toLowerCase()
  return token.startsWith('0x') ? Number.parseInt(token.slice(2), 16) : Number.parseInt(token, 10)
}
export function analyzeSource(source, file = '<memory>') {
  const result = { file, dispatchCases: [], packetConstructors: [], handlerAttributes: [], enumMembers: [] }
  if (packetFilePattern.test(path.basename(file))) {
    for (const match of source.matchAll(/\bcase\s+(-?(?:0x[\da-f]+|\d+))\s*:/gi))
      result.dispatchCases.push({ code: parseInteger(match[1]), line: lineAt(source, match.index) })
  }
  for (const match of source.matchAll(/\bnew\s+GSPacketIn\s*\(\s*(-?(?:0x[\da-f]+|\d+))\s*(?=[,)])/gi))
    result.packetConstructors.push({ code: parseInteger(match[1]), line: lineAt(source, match.index) })
  const handlerPattern = /\[PacketHandler\s*\(\s*(-?(?:0x[\da-f]+|\d+))\s*,\s*"([^"]*)"\s*\)\s*\]\s*(?:\r?\n\s*)*(?:(?:public|internal|protected|private|abstract|sealed|partial|static)\s+)*class\s+([A-Za-z_]\w*)/g
  for (const match of source.matchAll(handlerPattern))
    result.handlerAttributes.push({ code: parseInteger(match[1]), description: match[2], className: match[3], line: lineAt(source, match.index) })
  const enumPattern = /\benum\s+(e(?:Fight)?PackageType)\s*\{([\s\S]*?)\}/g
  for (const enumMatch of source.matchAll(enumPattern)) {
    const bodyOffset = enumMatch.index + enumMatch[0].indexOf('{') + 1
    for (const member of enumMatch[2].matchAll(/([A-Za-z_]\w*)\s*=\s*(-?(?:0x[\da-f]+|\d+))/gi))
      result.enumMembers.push({ enumName: enumMatch[1], memberName: member[1], code: parseInteger(member[2]), line: lineAt(source, bodyOffset + member.index) })
  }
  return result
}
export function buildInventory(files) {
  const sources = files.map(({ file, content }) => analyzeSource(content, file))
  const dispatch = sources.flatMap(source => source.dispatchCases.map(item => ({ ...item, file: source.file })))
  const constructors = sources.flatMap(source => source.packetConstructors.map(item => ({ ...item, file: source.file })))
  const handlers = sources.flatMap(source => source.handlerAttributes.map(item => ({ ...item, file: source.file })))
  const enums = sources.flatMap(source => source.enumMembers.map(item => ({ ...item, file: source.file })))
  const groupedHandlers = new Map()
  for (const handler of handlers) {
    const entries = groupedHandlers.get(handler.code) ?? []
    entries.push(handler)
    groupedHandlers.set(handler.code, entries)
  }
  const duplicateHandlerCodes = [...groupedHandlers.entries()].filter(([, entries]) => entries.length > 1).map(([code, entries]) => ({ code, handlers: entries }))
  return {
    schemaVersion: 1, generatedAt: null,
    methodology: {
      classification: 'Static regex inventory; not a C# compiler or complete syntax parser.',
      dispatchScope: 'Numeric case labels are collected only from known peer dispatch source filenames.',
      constructorScope: 'Only numeric-literal new GSPacketIn(...) constructors are collected.',
      handlerScope: 'Only [PacketHandler(n, "description")] followed by a class declaration is collected.',
      enumScope: 'Only explicitly assigned numeric members of ePackageType/eFightPackageType are collected.',
      namespaceRule: 'Peer service opcodes and SWF client PacketHandlerAttribute opcodes are separate namespaces and are not cross-compared.',
      limitations: [
        'Comments and inactive preprocessor branches are not semantically removed.',
        'Computed constants, enum aliases without explicit values, target-typed construction and other packet classes are not included.',
        'A dispatch code absent from scanned handler attributes is a review lead, not proof of a missing handler.',
      ],
    },
    summary: {
      sourceFiles: sources.length, dispatchCaseOccurrences: dispatch.length, packetConstructorOccurrences: constructors.length,
      handlerAttributeOccurrences: handlers.length, enumMemberOccurrences: enums.length,
      uniqueDispatchCodes: new Set(dispatch.map(item => item.code)).size,
      uniqueHandlerCodes: new Set(handlers.map(item => item.code)).size,
      duplicateHandlerCodes: duplicateHandlerCodes.length,
    },
    dispatchCases: dispatch, packetConstructors: constructors, handlerAttributes: handlers, enumMembers: enums, duplicateHandlerCodes,
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = walk(repoRoot).map(file => ({ file: path.relative(repoRoot, file).split(path.sep).join('/'), content: fs.readFileSync(file, 'utf8') }))
  process.stdout.write(JSON.stringify(buildInventory(files), null, 2) + '\n')
}
