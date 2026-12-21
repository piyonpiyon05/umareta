import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { birthRequestSchema, actionSchemaFor, actionResponseSchema } from '../src/index.ts'
import { species } from '../../rules/src/index.ts'

const requestId = randomUUID()
const lifeId = randomUUID()
const targetId = randomUUID()
const base = { requestId, lifeId }

test('全種族の初回誕生と転生、未知の種族と不正なID', () => {
  const birth = (species, previousLifeId = null) =>
    birthRequestSchema.safeParse({ requestId, species, previousLifeId }).success
  for (const kind of species) {
    assert.ok(birth(kind))
    assert.ok(birth(kind, lifeId))
  }
  assert.ok(!birth('stone'))
  assert.ok(!birth('crab', ''))
})

for (const [kind, action, extra] of [
  ['crab', 'pinch', { targetId }], ['crab', 'burrow', {}],
  ['mushroom', 'spores', {}], ['mushroom', 'connect', { targetId }],
  ['pigeon', 'fly', {}], ['pigeon', 'drop', {}],
]) {
  test(action + ' は対応する種族だけが実行できる', () => {
    for (const candidate of species) {
      const schema = actionSchemaFor({ id: lifeId, species: candidate })
      assert.equal(schema.safeParse({ ...base, action, ...extra }).success, candidate === kind)
    }
  })
}

test('対象の欠落、自己指定、個体の不一致、余分な項目を拒否', () => {
  const schema = actionSchemaFor({ id: lifeId, species: 'crab' })
  for (const payload of [
    { action: 'pinch' }, { action: 'pinch', targetId: lifeId },
    { action: 'pinch', targetId: 'bad' }, { action: 'burrow', targetId },
    { action: 'burrow', lifeId: targetId }, { action: 'burrow', requestId: 1 },
    { action: 'fly', species: 'pigeon' }, { action: 'unknown' },
  ]) assert.ok(!schema.safeParse({ ...base, ...payload }).success)
})

test('応答の成否と再使用待ち時間を検証', () => {
  const valid = data => actionResponseSchema.safeParse({ requestId, ...data }).success
  assert.ok(valid({ ok: true, cooldownUntil: new Date().toISOString() }))
  assert.ok(valid({ ok: false, error: 'OUT_OF_RANGE' }))
  assert.ok(valid({ ok: false, error: 'COOLDOWN', retryAfterMs: 200 }))
  assert.ok(!valid({ ok: false, error: 'COOLDOWN' }))
  assert.ok(!valid({ ok: false, error: 'COOLDOWN', retryAfterMs: -1 }))
  assert.ok(!valid({ ok: true, error: 'LIFE_ENDED' }))
})
