// Everything the side panel and the server say to each other.

export type Platform = 'youtube' | 'netflix'

export type Viewer = {
  id: string
  name: string
  /** Seconds into the video. */
  time: number
  playing: boolean
  /** Sharing play, pause and seek with the others who are in sync. */
  synced: boolean
}

export type Message = {
  id: string
  userId: string
  name: string
  text: string
  /** The moment in the video the message was written about, in seconds. Null for live streams. */
  time: number | null
  /** When it was sent, in epoch milliseconds. */
  at: number
}

/** Where the synced group is. `time` is already correct at the moment it is sent. */
export type Playback = { time: number; playing: boolean; by: string }

export type Join = {
  /** A secret kept by the browser. Others only ever see an id derived from it. */
  token: string
  name: string
  platform: Platform
  videoId: string
  /** Friends who type the same code get a room of their own. Empty for everyone. */
  code: string
  time: number
  playing: boolean
}

export type Joined = { you: string; viewers: Viewer[]; messages: Message[] }
export type Reply<T = object> = ({ ok: true } & T) | { ok: false; error: string }

export type ClientEvents = {
  join: (join: Join, reply: (r: Reply<Joined>) => void) => void
  leave: () => void
  say: (m: { text: string; time: number | null }, reply: (r: Reply) => void) => void
  where: (w: { time: number; playing: boolean }) => void
  sync: (s: { on: boolean; time: number; playing: boolean }, reply: (r: Reply<{ playback: Playback | null }>) => void) => void
  control: (c: { time: number; playing: boolean }) => void
}

export type ServerEvents = {
  viewers: (viewers: Viewer[]) => void
  message: (m: Message) => void
  playback: (p: Playback) => void
}

export const limits = { name: 24, text: 500, code: 24, history: 200 }
