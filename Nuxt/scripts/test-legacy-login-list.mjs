import assert from 'node:assert/strict'
import { createLoginSelectListXml } from '../server/utils/legacyLoginList.ts'

const now = new Date(2027, 0, 1, 12, 0, 0)
const rows = [
  {
    id: 101,
    username: 'player-one',
    nickname: 'Alpha & <Beta>',
    grade: 10,
    sex: 0,
    guild_name: 'Guild "A"',
  },
  {
    id: 102,
    username: 'player-two',
    nickname: 'Gamma',
    grade: 12,
    sex: 1,
    guild_name: null,
  },
]

const xml = createLoginSelectListXml(rows, now)
assert.match(xml, /<Result value="true" message="Success!">/)
assert.match(xml, /<Item ID="101"/)
assert.match(xml, /NickName="Alpha &amp; &lt;Beta&gt;"/)
assert.match(xml, /ConsortiaName="Guild &quot;A&quot;"/)
assert.match(xml, /Sex="false"/)
assert.match(xml, /Sex="true"/)
assert.doesNotMatch(xml, /Sex="[01]"/)
assert.match(xml, /IsFirst="2"/)
assert.match(xml, /LastDate="2026-12-31T12:00:00"/)

const blankNickname = createLoginSelectListXml([{ ...rows[0], nickname: '' }], now)
assert.equal(blankNickname, '<Result value="true" message="Success!"></Result>')
assert.doesNotMatch(blankNickname, /<Item\\b/)
assert.equal(
  createLoginSelectListXml([], now),
  '<Result value="false" message="Fail!" />',
)

console.log('PASS: legacy LoginSelectList XML numeric Sex values, escaping and failure envelope')
