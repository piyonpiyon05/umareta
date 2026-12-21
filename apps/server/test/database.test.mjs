import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'

test('空のPostgreSQLから生涯を管理する', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const orm = drizzle(db)
  const config = { migrationsFolder: fileURLToPath(new URL('../migrations/', import.meta.url)) }
  await migrate(orm, config)
  const { rows: [a, b] } = await db.query(
    "INSERT INTO players(nickname) VALUES ('かに吉'), ('ぽふ') RETURNING id",
  )
  const born = (id, generation, species = 'crab') => db.query(
    'INSERT INTO lives(player_id,generation,species,x) VALUES ($1,$2,$3,3000)',
    [id, generation, species],
  )
  await t.test('再実行してもデータが残る', async () => {
    await migrate(orm, config)
    assert.equal((await db.query('SELECT id FROM players')).rows.length, 2)
  })
  await t.test('セッションの重複と存在しない親を拒否', async () => {
    const session = id => db.query(
      "INSERT INTO sessions(player_id,token_digest,expires_at) VALUES ($1,'test',now()+interval '1 day')", [id],
    )
    await session(a.id)
    await assert.rejects(session(b.id), { code: '23505' })
    await assert.rejects(born(crypto.randomUUID(), 1), { code: '23503' })
  })
  await t.test('別プレイヤーの同時生存を許可し、同一プレイヤーの別世代の同時生存を拒否', async () => {
    await born(a.id, 1)
    await born(b.id, 1, 'mushroom')
    await assert.rejects(born(a.id, 2), {
      code: '23505', constraint: 'lives_one_alive_per_player',
    })
  })
  await t.test('死亡後も同じ世代を再利用できず、次世代には転生できる', async () => {
    await db.query("UPDATE lives SET died_at=now(), cause='寄せ鍋' WHERE player_id=$1", [a.id])
    await assert.rejects(born(a.id, 1), { code: '23505', constraint: 'lives_player_generation' })
    await assert.rejects(born(a.id, 2, 'stone'), { code: '23514' })
    await born(a.id, 2, 'pigeon')
    const history = await db.query(
      'SELECT generation, cause FROM lives WHERE player_id=$1 ORDER BY generation', [a.id],
    )
    assert.deepEqual(history.rows, [{ generation: 1, cause: '寄せ鍋' }, { generation: 2, cause: null }])
  })
})
