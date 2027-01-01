import assert from 'node:assert/strict'
import { parseGameSocketTargets } from '../server/utils/gameSocketTargets.ts'

const valid = [
  { id: 'center_1', host: 'game-server.example.com', port: 9202 },
  { id: 'ipv4', host: '192.0.2.10', port: 9203 },
  { id: 'ipv6', host: '2001:db8::10', port: 9204 },
]

assert.deepEqual(parseGameSocketTargets(valid), valid)
assert.deepEqual(parseGameSocketTargets(JSON.stringify(valid)), valid)
assert.deepEqual(
  parseGameSocketTargets([{ id: 'local', host: 'localhost', port: 1 }]),
  [{ id: 'local', host: 'localhost', port: 1 }],
)

const invalidValues = [
  null,
  '',
  'not-json',
  '[]',
  [null],
  ['not-an-object'],
  [{ id: 'bad id', host: 'localhost', port: 80 }],
  [{ id: 'duplicate', host: 'localhost', port: 80 }, { id: 'duplicate', host: '127.0.0.1', port: 81 }],
  [{ id: 'bad-host', host: '-invalid.example.com', port: 80 }],
  [{ id: 'bad-host', host: 'invalid-.example.com', port: 80 }],
  [{ id: 'bad-host', host: 'bad host.example.com', port: 80 }],
  [{ id: 'bad-host', host: '999.999.999.999', port: 80 }],
  [{ id: 'bad-port', host: 'localhost', port: 0 }],
  [{ id: 'bad-port', host: 'localhost', port: 65536 }],
  [{ id: 'bad-port', host: 'localhost', port: 80.5 }],
]

for (const value of invalidValues) {
  assert.throws(() => parseGameSocketTargets(value), Error)
}

console.log('PASS: game socket target parsing accepts DNS/IPv4/IPv6 and rejects malformed deployment configuration')
