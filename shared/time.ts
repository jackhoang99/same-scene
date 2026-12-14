/** 75 -> "1:15", 3675 -> "1:01:15" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Where a video is now, given where it was at `since` (epoch ms). */
export function nowAt(p: { time: number; playing: boolean }, since: number, now = Date.now()): number {
  return p.playing ? p.time + (now - since) / 1000 : p.time
}

/** True when a message is about a moment the viewer has not reached yet. */
export function isAhead(messageTime: number | null, viewerTime: number, grace = 3): boolean {
  return messageTime !== null && messageTime > viewerTime + grace
}
