import type { Platform } from '../shared/protocol.ts'

/** What the content script tells the panel about the video on the page. */
export type VideoState = {
  platform: Platform
  videoId: string
  title: string
  time: number
  duration: number
  playing: boolean
  /** No fixed length, so moments in it cannot be linked to. */
  live: boolean
  /** False during ads, seeking and buffering, when the time cannot be trusted. */
  ready: boolean
}

export type FromPage =
  | { type: 'state'; state: VideoState | null }
  /** The viewer pressed play, pause or moved the video. */
  | { type: 'control'; state: VideoState }
  /** Netflix only accepts a new time through its own player, which the panel has to reach. */
  | { type: 'netflix-seek'; time: number }

export type ToPage =
  /** Follow the group. Not reported back as something the viewer did. */
  | { type: 'follow'; time: number; playing: boolean }
  /** The viewer asked to go to a moment. */
  | { type: 'seek'; time: number }
