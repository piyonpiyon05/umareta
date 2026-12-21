import { actionResponseSchema, type ActionRequest, type Species } from '@umareta/contracts'
import { species } from '@umareta/rules'

export const selectableSpecies: readonly Species[] = species

export function parseActionResponse(request: ActionRequest, payload: unknown) {
  const result = actionResponseSchema.safeParse(payload)
  return result.success && result.data.requestId === request.requestId ? result.data : null
}
