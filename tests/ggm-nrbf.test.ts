import assert from 'node:assert/strict'
import test from 'node:test'
import { clone, decode, encode } from '../server/ggm/nrbf'
import { listTraits, makeLoadout, makeTraits, parseGear, parseTraits, traitAllowed, traitTier } from '../server/ggm/items'

// Synthetic save. A string is defined once and referenced by two other fields.
function fixture() {
  const b = (...bytes: number[]) => Buffer.from(bytes)
  const i = (value: number) => {
    const dst = Buffer.alloc(4)
    dst.writeInt32LE(value)
    return dst
  }
  const text = (value: string) => Buffer.concat([b(Buffer.byteLength(value)), Buffer.from(value)])
  const keys = ['gold', 'enabled', 'scale', 'name', 'alias', 'other', 'empty']
  return Buffer.concat([
    b(0), i(1), i(-1), i(1), i(0), b(12), i(2), text('Assembly-CSharp'),
    b(5), i(1), text('PLayerData'), i(keys.length), ...keys.map(text),
    b(0, 0, 0, 1, 1, 1, 1), b(8, 1, 11), i(2),
    i(1234), b(1), b(0, 0, 128, 63), b(6), i(3), text('盾卫'),
    b(9), i(3), b(9), i(3), b(10, 11),
  ])
}

test('GGM preserves unknown fields and shared string definitions byte for byte', () => {
  const data = fixture()
  const saved = decode(data, 'PLayerData')
  assert.deepEqual(saved, { gold: 1234, enabled: true, scale: 1, name: '盾卫', alias: '盾卫', other: '盾卫', empty: null })
  assert.deepEqual(encode(clone(saved)), data)
  const copy = clone(saved)
  copy.name = '守护者'.repeat(2000)
  copy.scale = 0.25
  copy.gold = 4321
  copy.empty = ''
  copy.enabled = false
  const changed = encode(copy)
  assert.deepEqual(decode(changed), copy)
  assert.deepEqual(encode(decode(changed)), changed)
  assert.deepEqual(encode(saved), data)
  copy.name = null
  assert.deepEqual(decode(encode(copy)), copy)
})

test('GGM rejects unknown records, damaged headers, truncation and invalid edits', () => {
  const data = fixture()
  for (let size = 0; size < data.length; size++) assert.throws(() => decode(data.subarray(0, size)))
  assert.throws(() => decode(data, 'SaveFiles'))
  assert.throws(() => decode(Buffer.concat([data, Buffer.from([0])])))
  const badRef = Buffer.from(data)
  badRef[badRef.length - 6] = 30
  assert.throws(() => decode(badRef))
  const badType = Buffer.from(data)
  badType[badType.indexOf('PLayerData')] = 88
  assert.throws(() => decode(badType))
  const changed = decode(data)
  assert.throws(() => encode({ ...changed }))
  for (const field of [{ gold: 2147483648 }, { gold: 0.25 }, { scale: Infinity }, { name: 1 }, { enabled: 1 }, { extra: 0 }]) {
    assert.throws(() => encode(Object.assign(clone(changed), field)))
  }
})

test('GGM gear and special traits use distinct slot, rarity and delimiter rules', () => {
  const labels = { ABFastWits: '机敏', ABFastWits_Quirk_Description_level_3: '经验提升[additionalStat_1_percentage_level_3]。' }
  const gear = makeLoadout(['MythriliumSword', 'BookOfHolyLight'], labels)
  assert.equal(gear, 'MythriliumSword_0_1100_0_0_Ordinary-BookOfHolyLight_1_275_0_0_Universal Epic')
  assert.equal(parseGear(gear, labels)[1].quality, '通用 · 史诗')
  const traits = makeTraits(['ABFastWits', 'ABFirmAsARock'], labels)
  assert.equal(traits, 'ABFastWits.0.3-ABFirmAsARock.1.3-')
  assert.equal(parseTraits(traits, labels)[0].detail, '经验提升24%。')
  assert.equal(listTraits(labels).length, 73)
  assert.equal(traitTier('ABFirmAsARock'), 3)
  assert(traitAllowed('ABHealingShieldbearer', 'Knight'))
  assert(!traitAllowed('ABHealingShieldbearer', 'Archer'))
  assert.throws(() => makeTraits(['ABFastWits', 'ABFastWits'], labels))
  assert.throws(() => makeLoadout(['MythriliumSword', 'MythriliumSword'], labels))
  assert.throws(() => makeLoadout(['constructor'], labels))
  assert.equal(parseTraits('constructor.1.3-', labels)[0].name, 'constructor')
  assert.equal(parseGear('constructor_0_50_0_0_Ordinary', labels)[0].name, 'constructor')
  assert.throws(() => parseTraits('ABFastWits.4.3-', labels))
})
