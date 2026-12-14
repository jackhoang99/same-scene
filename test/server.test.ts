import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import { createApp } from '../server/app.ts'
import { memoryStore, mongoStore } from '../server/store.ts'
import type { ClientEvents, Join, Joined, Message, Playback, Reply, ServerEvents, Viewer } from '../shared/protocol.ts'

type Client = Socket<ServerEvents, ClientEvents>
// Set TEST_MONGODB_URI to run the same tests against a real database.
const store = process.env.TEST_MONGODB_URI ? await mongoStore(process.env.TEST_MONGODB_URI) : memoryStore()
const app = createApp(store)
const clients: Client[] = []
let url = ''
const run = Date.now().toString(36)

before(async () => {
  app.http.listen(0)
  await once(app.http, 'listening')
  url = `http://localhost:${(app.http.address() as AddressInfo).port}`
})
after(async () => {
  clients.forEach((c) => c.close())
  await app.io.close()
  await store.close()
})

const connect = (origin?: string): Client => {
  const c: Client = io(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: origin ? { origin } : undefined })
  clients.push(c)
  return c
}
const join = async (c: Client, name: string, video: string, more: Partial<Join> = {}): Promise<Joined> => {
  const r: Reply<Joined> = await c.emitWithAck('join', {
    token: `token-of-${name}-1234567890`, name, platform: 'youtube', videoId: `${video}-${run}`, code: '', time: 0, playing: false, ...more,
  })
  assert.ok(r.ok, r.ok ? '' : r.error)
  return r
}
const next = <T>(c: Client, event: keyof ServerEvents) => new Promise<T>((ok) => c.once(event, ok as never))

test('messages reach the room and are there for whoever comes later', async () => {
  const [a, b, late] = [connect(), connect(), connect()]
  await join(a, 'Mai', 'chat')
  await join(b, 'Leo', 'chat')
  const got = next<Message>(b, 'message')
  assert.deepEqual(await a.emitWithAck('say', { text: '  hello  ', time: 12.5 }), { ok: true })
  const m = await got
  assert.equal(m.text, 'hello')
  assert.equal(m.time, 12.5)
  assert.equal(m.name, 'Mai')
  const history = await join(late, 'Anh', 'chat')
  assert.deepEqual(history.messages, [m])
  assert.equal(history.viewers.length, 3)
})

test('a code gives friends a room of their own', async () => {
  const [a, b] = [connect(), connect()]
  await join(a, 'Mai', 'code', { code: 'Popcorn' })
  await a.emitWithAck('say', { text: 'just us', time: 1 })
  assert.equal((await join(b, 'Leo', 'code')).messages.length, 0)
  assert.equal((await join(b, 'Leo', 'code', { code: 'popcorn' })).messages.length, 1)
})

test('two tabs of one person count once, and the secret token is never shown', async () => {
  const [a, b] = [connect(), connect()]
  const first = await join(a, 'Mai', 'tabs')
  const second = await join(b, 'Mai', 'tabs')
  assert.equal(first.you, second.you)
  assert.equal(second.viewers.length, 1)
  assert.ok(!JSON.stringify(second).includes('token-of'))
})

test('synced viewers follow each other, others are left alone', async () => {
  const [a, b, c] = [connect(), connect(), connect()]
  await join(a, 'Mai', 'sync', { time: 20 })
  await join(b, 'Leo', 'sync')
  await join(c, 'Anh', 'sync')
  const lead = await a.emitWithAck('sync', { on: true, time: 100, playing: true })
  assert.ok(lead.ok && lead.playback === null)
  await new Promise((r) => setTimeout(r, 300))
  const follow = await b.emitWithAck('sync', { on: true, time: 3, playing: false })
  assert.ok(follow.ok && follow.playback)
  assert.ok(follow.playback.playing && follow.playback.time >= 100.25 && follow.playback.time < 102)
  let leaked = false
  c.on('playback', () => (leaked = true))
  const moved = next<Playback>(a, 'playback')
  b.emit('control', { time: 40, playing: false })
  assert.deepEqual(await moved, { time: 40, playing: false, by: 'Leo' })
  c.emit('control', { time: 5, playing: true })
  await new Promise((r) => setTimeout(r, 100))
  assert.equal(leaked, false)
})

test('leaving updates the viewer list', async () => {
  const [a, b] = [connect(), connect()]
  await join(a, 'Mai', 'leave')
  await join(b, 'Leo', 'leave')
  await next(a, 'viewers').catch(() => {})
  const gone = next<Viewer[]>(a, 'viewers')
  b.close()
  assert.deepEqual((await gone).map((v) => v.name), ['Mai'])
})

test('bad input and flooding are refused', async () => {
  const c = connect()
  assert.equal((await c.emitWithAck('say', { text: 'hi', time: 0 })).ok, false)
  assert.equal((await c.emitWithAck('join', { videoId: '../x' } as Join)).ok, false)
  await join(c, 'Mai', 'flood')
  assert.equal((await c.emitWithAck('say', { text: '   ', time: 0 })).ok, false)
  const sent = []
  for (let i = 0; i < 8; i++) sent.push((await c.emitWithAck('say', { text: `${i}`, time: 0 })).ok)
  assert.deepEqual(sent, [true, true, true, true, true, true, false, false])
})

test('web pages cannot connect, the extension can', async () => {
  const page = connect('https://example.com')
  await new Promise<void>((ok) => page.once('connect_error', () => ok()))
  const extension = connect('chrome-extension://abcdefghijklmnop')
  await new Promise<void>((ok) => extension.once('connect', ok))
})
