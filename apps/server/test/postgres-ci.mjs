import assert from 'node:assert/strict'
import postgres from 'postgres'

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('CI database only')
const sql = postgres({
  host: '127.0.0.1', port: 5432, username: 'umareta', database: 'umareta',
  password: process.env.POSTGRES_PASSWORD, max: 1,
})
try {
  await sql.begin(async tx => {
    const [{ id }] = await tx`INSERT INTO players(nickname) VALUES ('ci') RETURNING id`
    await tx`INSERT INTO lives(player_id,generation,species,x) VALUES (${id},1,'crab',3000)`
    await assert.rejects(
      tx.savepoint(async sp => {
        await sp`INSERT INTO lives(player_id,generation,species,x) VALUES (${id},2,'pigeon',3000)`
      }),
      { code: '23505', constraint_name: 'lives_one_alive_per_player' },
    )
    await tx`UPDATE lives SET died_at=now(), cause='寄せ鍋' WHERE player_id=${id}`
    await tx`INSERT INTO lives(player_id,generation,species,x) VALUES (${id},2,'pigeon',3000)`
  })
  console.log('PostgreSQL migration, single living character and rebirth verified')
} finally {
  await sql.end()
}
