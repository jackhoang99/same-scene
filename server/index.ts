import { createApp } from './app.ts'
import { memoryStore, mongoStore } from './store.ts'

const uri = process.env.MONGODB_URI
const port = Number(process.env.PORT) || 3000

const store = uri ? await mongoStore(uri) : memoryStore()
const { http, io } = createApp(store)
http.listen(port, () => {
  console.log(`Watch & Chat server on http://localhost:${port}, chats kept in ${uri ? 'MongoDB' : 'memory only'}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, async () => {
    await io.close()
    await store.close()
    process.exit(0)
  })
