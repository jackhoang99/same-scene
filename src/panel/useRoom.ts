import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import type { ClientEvents, Message, Playback, ServerEvents, Viewer } from '../../shared/protocol.ts'
import { nowAt } from '../../shared/time.ts'
import type { ToPage, VideoState } from '../page.ts'
import type { Settings } from './useSettings.ts'

export type Note = { id: string; note: string }
export type Item = Message | Note
export type Status = 'connecting' | 'open' | 'offline'

// How far a synced video may drift, in seconds, before it is pulled back.
const DRIFT = 2

export function useRoom(settings: Settings, video: VideoState | null, tell: (m: ToPage) => void) {
  const [status, setStatus] = useState<Status>('connecting')
  const [you, setYou] = useState('')
  const [viewers, setViewers] = useState<Viewer[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [synced, setSynced] = useState(false)
  const [error, setError] = useState('')
  const socket = useRef<Socket<ServerEvents, ClientEvents> | null>(null)
  const latest = useRef({ video, synced })
  latest.current = { video, synced }
  const group = useRef<(Playback & { since: number }) | null>(null)

  const { server, token, name, code } = settings
  const room = video ? `${video.platform}:${video.videoId}:${code}` : ''

  const note = (text: string) => setItems((all) => [...all, { id: crypto.randomUUID(), note: text }])
  const follow = (p: Playback) => {
    group.current = { ...p, since: Date.now() }
    tell({ type: 'follow', time: p.time, playing: p.playing })
  }

  useEffect(() => {
    if (!room || !name) return
    let me = ''
    let known: Map<string, string> | null = null
    setStatus('connecting')
    setItems([])
    setViewers([])
    setSynced(false)
    group.current = null

    const s: Socket<ServerEvents, ClientEvents> = io(server, { transports: ['websocket'], forceNew: true, reconnectionDelayMax: 5000 })
    socket.current = s
    s.on('connect', async () => {
      const v = latest.current.video
      if (!v) return
      const r = await s.emitWithAck('join', {
        token, name, code, platform: v.platform, videoId: v.videoId, time: v.time, playing: v.playing,
      })
      if (!r.ok) return setError(r.error)
      me = r.you
      known = new Map(r.viewers.map((x) => [x.id, x.name]))
      setYou(r.you)
      setViewers(r.viewers)
      setItems(r.messages)
      setSynced(false)
      setError('')
      setStatus('open')
    })
    const down = () => {
      known = null
      setStatus('offline')
      setSynced(false)
      setViewers([])
      group.current = null
    }
    s.on('disconnect', down)
    s.on('connect_error', down)
    s.on('viewers', (list) => {
      if (!known) return
      const now = new Map(list.map((x) => [x.id, x.name]))
      for (const [id, who] of now) if (!known.has(id) && id !== me) note(`${who} joined`)
      for (const [id, who] of known) if (!now.has(id)) note(`${who} left`)
      known = now
      setViewers(list)
    })
    s.on('message', (m) => setItems((all) => [...all, m]))
    s.on('playback', follow)
    return () => {
      s.off()
      s.close()
      if (socket.current === s) socket.current = null
    }
  }, [room, server, token, name])

  // Tell the others where you are: straight away when you play or pause, otherwise every few seconds.
  const beat = Math.floor((video?.time ?? 0) / 4)
  useEffect(() => {
    const v = latest.current.video
    if (status === 'open' && v?.ready) socket.current?.emit('where', { time: v.time, playing: v.playing })
  }, [status, beat, video?.playing, video?.ready])

  // Ads and buffering push a synced video off the group's time. Pull it back once it plays again.
  useEffect(() => {
    const g = group.current
    if (!synced || !g || !video?.ready) return
    const target = nowAt(g, g.since)
    if (video.duration && target > video.duration - 1) return
    if (Date.now() - g.since > 1500 && (Math.abs(video.time - target) > DRIFT || video.playing !== g.playing))
      tell({ type: 'follow', time: target, playing: g.playing })
  }, [synced, video, tell])

  return {
    status, you, viewers, items, synced, error,
    clearError: () => setError(''),
    async say(text: string, time: number | null) {
      const r = await socket.current?.timeout(5000).emitWithAck('say', { text, time }).catch(() => null)
      setError(r?.ok ? '' : (r?.error ?? 'Your message did not reach the server. Try again.'))
      return !!r?.ok
    },
    async toggleSync() {
      const on = !synced
      const from = latest.current.video
      if (!from) return
      const r = await socket.current?.timeout(5000).emitWithAck('sync', { on, time: from.time, playing: from.playing }).catch(() => null)
      if (!r?.ok) return setError(r?.error ?? 'Syncing did not work. Try again.')
      setSynced(on)
      const v = latest.current.video
      if (!on) group.current = null
      else if (r.playback) follow(r.playback)
      else if (v) group.current = { time: v.time, playing: v.playing, by: name, since: Date.now() }
    },
    /** The viewer played, paused or moved the video themselves. */
    moved(v: VideoState) {
      if (!latest.current.synced) return
      group.current = { time: v.time, playing: v.playing, by: name, since: Date.now() }
      socket.current?.emit('control', { time: v.time, playing: v.playing })
    },
  }
}
