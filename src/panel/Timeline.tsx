import type { Viewer } from '../../shared/protocol.ts'
import { clock } from '../../shared/time.ts'
import type { VideoState } from '../page.ts'
import { Avatar } from './Avatar.tsx'
import type { Item } from './useRoom.ts'

const BARS = 48

/** The whole video as a strip: where it was talked about, and where everyone is now. */
export function Timeline({ video, viewers, you, items, seek }: {
  video: VideoState
  viewers: Viewer[]
  you: string
  items: Item[]
  seek: (time: number) => void
}) {
  const { duration } = video
  if (!duration) return null
  const at = (time: number) => Math.min(1, time / duration)

  const talk = Array<number>(BARS).fill(0)
  for (const i of items) if ('text' in i && i.time !== null) talk[Math.min(BARS - 1, Math.floor(at(i.time) * BARS))]++
  const most = Math.max(1, ...talk)

  // People at nearly the same moment share a spot, so their circles fan out instead of hiding each other.
  const people = viewers.map((v) => (v.id === you ? { ...v, time: video.time } : v)).sort((a, b) => a.time - b.time)
  const spots: { x: number; who: Viewer[] }[] = []
  for (const v of people) {
    const last = spots.at(-1)
    // A circle takes about 9% of the strip, and each overlapping one 6% more.
    if (last && at(v.time) - last.x < 0.09 + 0.06 * (last.who.length - 1)) last.who.push(v)
    else spots.push({ x: at(v.time), who: [v] })
  }

  return (
    <section className="timeline" aria-label="Where everyone is in the video">
      <div className="people">
        {spots.map((s) => (
          <div key={s.who[0].id} className="spot" style={{ left: `${s.x * 100}%`, translate: `${-s.x * 100}%` }}>
            {s.who.map((v) => (
              <span key={v.id} className={v.id === you ? 'you' : undefined} title={`${v.id === you ? 'You' : v.name} at ${clock(v.time)}`}>
                <Avatar id={v.id} name={v.name} />
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="talk" aria-hidden="true">
        {talk.map((n, i) => (
          <i key={i} className={(i + 0.5) / BARS <= at(video.time) ? 'past' : ''} style={{ height: `${n ? 30 + (n / most) * 70 : 14}%` }} />
        ))}
      </div>
      <input
        type="range"
        aria-label="Go to a moment in the video"
        aria-valuetext={clock(video.time)}
        min={0}
        max={Math.floor(duration)}
        value={Math.floor(video.time)}
        onChange={(e) => seek(Number(e.target.value))}
      />
      <div className="ends">
        <span>{clock(video.time)}</span>
        <span>{clock(duration)}</span>
      </div>
    </section>
  )
}
