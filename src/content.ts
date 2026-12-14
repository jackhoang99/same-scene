import { nowAt } from '../shared/time.ts'
import { videoFromUrl } from '../shared/video.ts'
import type { FromPage, ToPage, VideoState } from './page.ts'

// The panel adds this script again to tabs that were open before the extension was installed.
const flag = globalThis as typeof globalThis & { watchAndChat?: true }
if (!flag.watchAndChat) {
  flag.watchAndChat = true
  start()
}

function start() {
  const ports = new Set<chrome.runtime.Port>()
  let watched: HTMLVideoElement | null = null
  let lastId = ''
  // What the group last told this video to do. Events that match it are ours, not the viewer's.
  let told: { time: number; playing: boolean; since: number } | null = null
  // The site loading another video, or Netflix still carrying out a seek, is not the viewer's doing either.
  let quietUntil = 0
  const quiet = (ms: number) => (quietUntil = Math.max(quietUntil, Date.now() + ms))

  const send = (message: FromPage) => ports.forEach((p) => p.postMessage(message))

  function title(platform: VideoState['platform']): string {
    const el =
      platform === 'youtube'
        ? document.querySelector('ytd-watch-metadata h1, ytd-reel-video-renderer[is-active] h2')
        : document.querySelector('[data-uia="video-title"]')
    const fromTab = document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*[-|]\s*(YouTube|Netflix)$/, '')
    return el?.textContent?.trim() || fromTab
  }

  function read(): VideoState | null {
    const which = videoFromUrl(location.href)
    const video = document.querySelector<HTMLVideoElement>('video.html5-main-video') ?? document.querySelector('video')
    if (!which || !video) return null
    if (which.videoId !== lastId) {
      lastId = which.videoId
      quiet(2000)
    }
    if (video !== watched) {
      watched = video
      for (const event of ['play', 'pause', 'seeking', 'seeked']) video.addEventListener(event, acted)
    }
    const ad = !!document.querySelector('.html5-video-player.ad-showing')
    return {
      ...which,
      title: title(which.platform),
      time: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      playing: !video.paused,
      live: video.duration === Infinity,
      ready: !ad && !video.seeking && video.readyState >= 3,
    }
  }

  function acted(event: Event) {
    const state = read()
    if (!state || event.target !== watched) return
    const ad = !!document.querySelector('.html5-video-player.ad-showing')
    if (Date.now() < quietUntil || ad || watched?.ended) return
    const ours = told && state.playing === told.playing && Math.abs(state.time - nowAt(told, told.since)) < 1.5
    if (ours && Date.now() - told!.since < 3000) return
    told = null
    send({ type: 'control', state })
  }

  function seek(time: number) {
    if (!watched) return
    if (location.hostname.endsWith('netflix.com')) send({ type: 'netflix-seek', time })
    else watched.currentTime = time
  }

  function onMessage(message: ToPage) {
    if (!watched) return
    if (message.type === 'seek') return seek(message.time)
    told = { time: message.time, playing: message.playing, since: Date.now() }
    if (Math.abs(watched.currentTime - message.time) > 0.8) {
      if (location.hostname.endsWith('netflix.com')) quiet(600)
      seek(message.time)
    }
    if (message.playing && watched.paused) void watched.play().catch(() => {})
    if (!message.playing && !watched.paused) watched.pause()
  }

  chrome.runtime.onConnect.addListener((port) => {
    ports.add(port)
    port.onMessage.addListener(onMessage)
    port.onDisconnect.addListener(() => ports.delete(port))
    port.postMessage({ type: 'state', state: read() } satisfies FromPage)
  })
  setInterval(() => ports.size && send({ type: 'state', state: read() }), 500)
}
