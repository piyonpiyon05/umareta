import { fileURLToPath } from 'node:url'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'

const password = process.env.POSTGRES_PASSWORD
if (!password) throw new Error('Set POSTGRES_PASSWORD in .env')

const client = postgres({
  host: '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  username: 'umareta',
  database: 'umareta',
  password,
  max: 1,
})
try {
  await migrate(drizzle(client), {
    migrationsFolder: fileURLToPath(new URL('../migrations/', import.meta.url)),
  })
  console.log('Database migrations complete')
} finally {
  await client.end()
}
