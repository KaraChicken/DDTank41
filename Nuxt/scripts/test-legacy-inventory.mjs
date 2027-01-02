import assert from 'node:assert/strict'
import { findLegacyUnchainDestination } from '../server/protocol/legacyInventory.ts'

assert.equal(findLegacyUnchainDestination([]), 31)
assert.equal(findLegacyUnchainDestination([31, 32, 33]), 34)
assert.equal(findLegacyUnchainDestination(Array.from({ length: 96 }, (_, index) => index + 31)), -1)
assert.equal(findLegacyUnchainDestination([31, 33]), 32)
assert.equal(findLegacyUnchainDestination([31], 33), 32)

console.log('PASS: legacy opcode 47 finds the first free bag slot from slot 31')
console.log('PASS: full bag returns no destination and never writes beyond slot capacity')
