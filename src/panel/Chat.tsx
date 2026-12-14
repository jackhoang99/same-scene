import { useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { limits } from '../../shared/protocol.ts'
import { clock, isAhead } from '../../shared/time.ts'
import type { VideoState } from '../page.ts'
import { Avatar } from './Avatar.tsx'
import { Send } from './icons.tsx'
import type { Item } from './useRoom.ts'

export function Chat({ items, you, video, shield, loading, error, say, seek }: {
  items: Item[]
  you: string
  video: VideoState
  shield: boolean
  loading: boolean
  error: string
  say: (text: string, time: number | null) => Promise<boolean>
  seek: (time: number) => void
}) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  // Messages the viewer chose to read early, or has already been past.
  const [seen] = useState(() => new Set<string>())
  const [, redraw] = useState(0)
  const log = useRef<HTMLOListElement>(null)
  const atEnd = useRef(true)

  useLayoutEffect(() => {
    if (atEnd.current && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [items.length, error])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    atEnd.current = true
    if (await say(text, video.live ? null : video.time)) setDraft('')
    setSending(false)
  }

  return (
    <>
      <ol
        className="log"
        ref={log}
        aria-live="polite"
        onScroll={(e) => {
          const el = e.currentTarget
          atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
        }}
      >
        {!items.length && (
          <li className="first">{loading ? 'Opening the chat' : 'No one has said anything about this video yet. Go first.'}</li>
        )}
        {items.map((m, i) => {
          if ('note' in m) return <li key={m.id} className="note">{m.note}</li>
          const before = items[i - 1]
          const follows = before && 'text' in before && before.userId === m.userId && m.at - before.at < 180_000
          const mine = m.userId === you
          const hidden = shield && !mine && !seen.has(m.id) && isAhead(m.time, video.time)
          if (!hidden) seen.add(m.id)
          return (
            <li key={m.id} className={`message${mine ? ' mine' : ''}${follows ? ' follows' : ''}`}>
              {!mine && !follows && <Avatar id={m.userId} name={m.name} />}
              {!follows && <b>{mine ? 'You' : m.name}</b>}
              {hidden ? (
                <button
                  type="button"
                  className="bubble ahead"
                  onClick={() => {
                    seen.add(m.id)
                    redraw((n) => n + 1)
                  }}
                >
                  Hidden until {clock(m.time!)}. Show it anyway
                </button>
              ) : (
                <p className="bubble">{m.text}</p>
              )}
              {m.time !== null && (
                <button type="button" className="moment" aria-label={`Go to ${clock(m.time)}`} onClick={() => seek(m.time!)}>
                  {clock(m.time)}
                </button>
              )}
            </li>
          )
        })}
      </ol>
      <form className="composer" onSubmit={submit}>
        {error && <p role="alert">{error}</p>}
        <input
          id="message"
          aria-label="Message"
          placeholder={video.live ? 'Say something' : `Say something about ${clock(video.time)}`}
          autoComplete="off"
          maxLength={limits.text}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" aria-label="Send" disabled={!draft.trim() || sending || loading}>
          <Send />
        </button>
      </form>
    </>
  )
}
