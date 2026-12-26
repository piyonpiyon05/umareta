import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { sessionResponseSchema } from '@umareta/contracts'

type Query = (statement: string, values: string[]) => Promise<Record<string, unknown>[]>
const ttl = 30 * 24 * 60 * 60
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

const resume = `
  WITH active AS (
    UPDATE players p SET last_seen_at = now()
    FROM sessions s
    WHERE s.token_digest = $1 AND s.expires_at > now() AND p.id = s.player_id
    RETURNING p.id, p.nickname
  )
  SELECT p.id AS "playerId", p.nickname,
    CASE WHEN l.id IS NULL THEN jsonb_build_object('state','unborn')
      WHEN l.died_at IS NULL THEN jsonb_build_object('state','alive','id',l.id,'species',l.species)
      ELSE jsonb_build_object('state','dead','id',l.id,'species',l.species,'cause',l.cause)
    END AS life
  FROM active p LEFT JOIN LATERAL (
    SELECT * FROM lives WHERE player_id = p.id ORDER BY generation DESC LIMIT 1
  ) l ON true`

// A single statement prevents a failed session insert from leaving an orphan player.
const createGuest = `
  WITH guest AS (
    INSERT INTO players(nickname) VALUES ('ななし') RETURNING id,nickname
  ), created AS (
    INSERT INTO sessions(player_id,token_digest,expires_at)
    SELECT id, $1, now() + $2::integer * interval '1 second' FROM guest RETURNING player_id
  )
  SELECT id AS "playerId", nickname, jsonb_build_object('state','unborn') AS life
  FROM guest JOIN created ON guest.id = created.player_id`

export function createApi(query: Query, origin: string) {
  const url = new URL(origin)
  const secure = url.protocol === 'https:'
  if (url.origin !== origin || !(secure || (url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname)))) throw new Error('Invalid APP_ORIGIN')
  const name = secure ? '__Host-umareta' : 'umareta-local'

  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    const send = (status: number, body: unknown) => {
      res.writeHead(status)
      res.end(JSON.stringify(body))
    }
    if (req.url !== '/api/session') return send(404, { error: 'NOT_FOUND' })
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST')
      return send(405, { error: 'METHOD_NOT_ALLOWED' })
    }
    if (req.headers.origin !== origin) return send(403, { error: 'INVALID_ORIGIN' })

    try {
      const token = req.headers.cookie?.split(';').map(c => c.trim())
        .find(c => c.startsWith(name + '='))?.slice(name.length + 1)
      let player = token && /^[\w-]{43}$/.test(token)
        ? (await query(resume, [digest(token)]))[0] : undefined
      if (!player) {
        const fresh = randomBytes(32).toString('base64url')
        player = (await query(createGuest, [digest(fresh), String(ttl)]))[0]
        res.setHeader('Set-Cookie', name + '=' + fresh +
          '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + ttl + (secure ? '; Secure' : ''))
      }
      send(200, sessionResponseSchema.parse({
        ...player, serverTime: new Date().toISOString(), report: null,
      }))
    } catch {
      res.removeHeader('Set-Cookie')
      send(503, { error: 'SESSION_UNAVAILABLE' })
    }
  })
}
