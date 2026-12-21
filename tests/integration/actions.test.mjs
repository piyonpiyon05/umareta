import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { parseActionResponse, selectableSpecies } from '../../apps/web/src/index.ts'
import { parseAction, parseBirth } from '../../apps/server/src/index.ts'

test.each(selectableSpecies)('選択可能な %s で誕生できる', species => {
  expect(parseBirth({ requestId: randomUUID(), species, previousLifeId: null }).success).toBe(true)
})

test('カニの操作には対応する要求IDの応答だけを反映する', () => {
  const life = { id: randomUUID(), species: 'crab' }
  const input = { requestId: randomUUID(), lifeId: life.id, action: 'burrow' }
  const accepted = parseAction(life, input)
  expect(accepted.success).toBe(true)
  const reply = { requestId: input.requestId, ok: true, cooldownUntil: new Date().toISOString() }
  expect(parseActionResponse(accepted.data, reply)).toEqual(reply)
  expect(parseActionResponse(input, { ...reply, requestId: randomUUID() })).toBeNull()
  expect(parseActionResponse(input, { ...reply, cooldownUntil: 123 })).toBeNull()
})
