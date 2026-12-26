import { z } from 'zod'

export const speciesSchema = z.enum(['mushroom', 'crab', 'pigeon'])
export type Species = z.infer<typeof speciesSchema>
export const lifeIdSchema = z.uuid()
export type LifeId = z.infer<typeof lifeIdSchema>

const requestId = z.uuid()
export const birthRequestSchema = z.strictObject({
  requestId,
  species: speciesSchema,
  previousLifeId: lifeIdSchema.nullable(),
})

const base = { requestId, lifeId: lifeIdSchema }
export const actionRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...base, action: z.literal('pinch'), targetId: lifeIdSchema }),
  z.strictObject({ ...base, action: z.literal('burrow') }),
  z.strictObject({ ...base, action: z.literal('spores') }),
  z.strictObject({ ...base, action: z.literal('connect'), targetId: lifeIdSchema }),
  z.strictObject({ ...base, action: z.literal('fly') }),
  z.strictObject({ ...base, action: z.literal('drop') }),
]).refine(input => !('targetId' in input) || input.targetId !== input.lifeId,
  { message: '別の個体を選んでね', path: ['targetId'] })

export type BirthRequest = z.infer<typeof birthRequestSchema>
export type ActionRequest = z.infer<typeof actionRequestSchema>

const owner = {
  pinch: 'crab', burrow: 'crab',
  spores: 'mushroom', connect: 'mushroom',
  fly: 'pigeon', drop: 'pigeon',
} as const satisfies Record<ActionRequest['action'], Species>

// 操作元の個体と種族はサーバー側のセッションから取得する。
export function actionSchemaFor(life: { id: LifeId; species: Species }) {
  return actionRequestSchema.refine(
    input => input.lifeId === life.id && owner[input.action] === life.species,
    { message: 'この個体では実行できないよ' },
  )
}

export const actionResponseSchema = z.union([
  z.strictObject({ requestId, ok: z.literal(true), cooldownUntil: z.iso.datetime() }),
  z.strictObject({
    requestId, ok: z.literal(false),
    error: z.enum(['INVALID_ACTION', 'OUT_OF_RANGE', 'LIFE_ENDED']),
  }),
  z.strictObject({
    requestId, ok: z.literal(false),
    error: z.literal('COOLDOWN'), retryAfterMs: z.int().positive(),
  }),
])
export type ActionResponse = z.infer<typeof actionResponseSchema>

export const sessionResponseSchema = z.strictObject({
  playerId: z.uuid(),
  nickname: z.string(),
  serverTime: z.iso.datetime(),
  report: z.null(),
  life: z.discriminatedUnion('state', [
    z.strictObject({ state: z.literal('unborn') }),
    z.strictObject({ state: z.literal('alive'), id: lifeIdSchema, species: speciesSchema }),
    z.strictObject({ state: z.literal('dead'), id: lifeIdSchema, species: speciesSchema, cause: z.string() }),
  ]),
})
export type SessionResponse = z.infer<typeof sessionResponseSchema>
