import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { limits } from '../shared/protocol.ts'
import type { ClientEvents, Join, Playback, ServerEvents, Viewer } from '../shared/protocol.ts'
import { nowAt } from '../shared/time.ts'
import type { Store } from './store.ts'

type Room = {
  /** By socket, because one person can have the same video open twice. */
  viewers: Map<string, Viewer>
  playback: (Playback & { since: number }) | null
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const seconds = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
const reply = (fn: unknown) => (typeof fn === 'function' ? (fn as (r: unknown) => void) : () => {})

/** Allows `count` calls per `ms`, per connection. */
function limiter(count: number, ms: number) {
  let calls: number[] = []
  return () => {
    const now = Date.now()
    calls = calls.filter((t) => now - t < ms)
    if (calls.length >= count) return false
    calls.push(now)
    return true
  }
}

function roomKey(join: Join): string | null {
  const id = text(join.videoId, 64)
  if (!/^[\w-]+$/.test(id) || !['youtube', 'netflix'].includes(join.platform)) return null
  return [join.platform, id, text(join.code, limits.code).toLowerCase()].join(':')
}

export function createApp(store: Store) {
  const http = createServer((req, res) => {
    const ok = req.url === '/health'
    res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' })
    res.end(JSON.stringify(ok ? { ok: true } : { error: 'Not found' }))
  })
  const io = new Server<ClientEvents, ServerEvents>(http, {
    transports: ['websocket'],
    maxHttpBufferSize: 10_000,
    // Browsers always send an origin. Only let the extension in, not any web page.
    allowRequest: (req, done) => {
      const { origin } = req.headers
      done(null, !origin || origin.startsWith('chrome-extension://'))
    },
  })
  const rooms = new Map<string, Room>()

  const list = (room: Room) => [...new Map([...room.viewers.values()].map((v) => [v.id, v])).values()]
  const tell = (key: string) => {
    const room = rooms.get(key)
    if (room) io.to(key).emit('viewers', list(room))
  }
  const current = (room: Room): Playback | null =>
    room.playback && { time: nowAt(room.playback, room.playback.since), playing: room.playback.playing, by: room.playback.by }

  io.on('connection', (socket) => {
    let key = ''
    let visit = 0
    const maySay = limiter(6, 6000)
    const mayMove = limiter(20, 5000)
    const here = () => {
      const room = rooms.get(key)
      const me = room?.viewers.get(socket.id)
      return room && me ? { room, me } : null
    }

    const leave = () => {
      visit++
      const at = here()
      if (!at) return
      at.room.viewers.delete(socket.id)
      socket.leave(key)
      if (![...at.room.viewers.values()].some((v) => v.synced)) at.room.playback = null
      if (at.room.viewers.size) tell(key)
      else rooms.delete(key)
      key = ''
    }

    socket.on('join', async (join, ack) => {
      const done = reply(ack)
      leave()
      const mine = visit
      const next = join && roomKey(join)
      const name = text(join?.name, limits.name)
      const token = text(join?.token, 100)
      if (!next || !name || token.length < 16) return done({ ok: false, error: 'That video or name is not valid.' })
      try {
        const messages = await store.recent(next)
        // The viewer may have moved to another video while the history was loading.
        if (mine !== visit || socket.disconnected) return
        key = next
        const room = rooms.get(key) ?? { viewers: new Map(), playback: null }
        rooms.set(key, room)
        const me: Viewer = {
          id: createHash('sha256').update(token).digest('hex').slice(0, 12),
          name,
          time: seconds(join.time),
          playing: join.playing === true,
          synced: false,
        }
        room.viewers.set(socket.id, me)
        socket.join(key)
        done({ ok: true, you: me.id, viewers: list(room), messages })
        tell(key)
      } catch (error) {
        console.error('Could not load the chat:', error)
        done({ ok: false, error: 'The chat history could not be loaded.' })
      }
    })

    socket.on('leave', leave)

    socket.on('say', async (m, ack) => {
      const done = reply(ack)
      const at = here()
      const body = text(m?.text, limits.text)
      if (!at || !body) return done({ ok: false, error: 'There is nothing to send.' })
      if (!maySay()) return done({ ok: false, error: 'You are sending messages very fast. Wait a few seconds.' })
      const room = key
      const message = {
        id: randomUUID(),
        userId: at.me.id,
        name: at.me.name,
        text: body,
        time: m.time === null ? null : seconds(m.time),
        at: Date.now(),
      }
      try {
        await store.add(room, message)
        io.to(room).emit('message', message)
        done({ ok: true })
      } catch (error) {
        console.error('Could not save a message:', error)
        done({ ok: false, error: 'Your message could not be saved. Try again.' })
      }
    })

    socket.on('where', (w) => {
      const at = here()
      if (!at || !mayMove()) return
      at.me.time = seconds(w?.time)
      at.me.playing = w?.playing === true
      tell(key)
    })

    socket.on('sync', (s, ack) => {
      const done = reply(ack)
      const at = here()
      if (!at) return done({ ok: false, error: 'Open a video first.' })
      at.me.synced = s?.on === true
      at.me.time = seconds(s?.time)
      at.me.playing = s?.playing === true
      const others = [...at.room.viewers.values()].some((v) => v.synced && v !== at.me)
      // The first person in sets the pace. Everyone after that catches up with them.
      if (at.me.synced && !others) at.room.playback = { time: at.me.time, playing: at.me.playing, by: at.me.name, since: Date.now() }
      if (!at.me.synced && !others) at.room.playback = null
      done({ ok: true, playback: at.me.synced && others ? current(at.room) : null })
      tell(key)
    })

    socket.on('control', (c) => {
      const at = here()
      if (!at?.me.synced || !mayMove()) return
      at.me.time = seconds(c?.time)
      at.me.playing = c?.playing === true
      at.room.playback = { time: at.me.time, playing: at.me.playing, by: at.me.name, since: Date.now() }
      const playback = current(at.room)!
      for (const [id, v] of at.room.viewers) if (v.synced && id !== socket.id) io.to(id).emit('playback', playback)
      tell(key)
    })

    socket.on('disconnect', leave)
  })

  return { http, io }
}
