import { actionSchemaFor, birthRequestSchema, type LifeId, type Species } from '@umareta/contracts'
import { species } from '@umareta/rules'

export const allowedSpecies: readonly Species[] = species
export const parseBirth = (payload: unknown) => birthRequestSchema.safeParse(payload)

export function parseAction(life: { id: LifeId; species: Species }, payload: unknown) {
  return actionSchemaFor(life).safeParse(payload)
}
export { createApi } from './session.js'
