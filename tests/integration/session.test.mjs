import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { test, expect } from 'vitest'
import { createApi } from '../../apps/server/src/session.ts'

test('Cookieでゲストを復元し、別ゲスト・期限切れ・異なるOriginを区別する', async () => {
  const db = new PGlite()
  const origin = 'https://umareta.example'
  const api = createApi(async (sql, values) => (await db.query(sql, values)).rows, origin)
  try {
    await migrate(drizzle(db), {
      migrationsFolder: fileURLToPath(new URL('../../apps/server/migrations/', import.meta.url)),
    })
    api.listen(0, '127.0.0.1')
    await once(api, 'listening')
    const url = 'http://127.0.0.1:' + api.address().port + '/api/session'
    const post = (headers = {}) => fetch(url, { method: 'POST', headers })
    expect((await post()).status).toBe(403)
    expect((await post({ origin: origin + '.invalid' })).status).toBe(403)
    expect((await fetch(url)).status).toBe(405)
    expect((await db.query('SELECT id FROM players')).rows).toHaveLength(0)

    const first = await post({ origin })
    const state = await first.json()
    expect(state.life.state).toBe('unborn')
    const set = first.headers.get('set-cookie')
    expect(set).toContain('HttpOnly')
    expect(set).toContain('SameSite=Lax')
    expect(set).toContain('; Secure')
    const cookie = set.split(';')[0]
    const token = cookie.split('=')[1]
    expect(JSON.stringify(state)).not.toContain(token)
    const record = (await db.query('SELECT token_digest FROM sessions')).rows[0]
    expect(record.token_digest).not.toBe(token)
    const visit = async headers => (await post({ origin, ...headers })).json()
    expect((await visit({ cookie })).playerId).toBe(state.playerId)
    expect((await visit({})).playerId).not.toBe(state.playerId)
    expect((await db.query('SELECT id FROM players')).rows).toHaveLength(2)
    await db.query("INSERT INTO lives(player_id,generation,species,x) VALUES ($1,1,'crab',3000)", [state.playerId])
    expect((await visit({ cookie })).life.state).toBe('alive')
    await db.exec("UPDATE lives SET died_at=now(), cause='寄せ鍋'")
    expect((await visit({ cookie })).life).toMatchObject({ state: 'dead', cause: '寄せ鍋' })
    await db.exec("UPDATE sessions SET expires_at=now()-interval '1 minute'")
    expect((await visit({ cookie })).playerId).not.toBe(state.playerId)
  } finally {
    api.close()
    await db.close()
  }
}, 30000)
