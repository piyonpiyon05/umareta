import postgres from 'postgres'
import { createApi } from '../dist/index.js'

const password = process.env.POSTGRES_PASSWORD
if (!password) throw new Error('Set POSTGRES_PASSWORD in .env')
const db = postgres({
  host: '127.0.0.1', port: Number(process.env.POSTGRES_PORT || 5432),
  database: 'umareta', username: 'umareta', password,
})
const port = Number(process.env.PORT || 3000)
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:' + port
const api = createApi((sql, values) => db.unsafe(sql, values), origin)
api.listen(port, '127.0.0.1', () => console.log('Session API listening on port ' + port))
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => api.close(() => db.end()))
}
