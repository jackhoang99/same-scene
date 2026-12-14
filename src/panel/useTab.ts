import { useCallback, useEffect, useRef, useState } from 'react'
import type { FromPage, ToPage, VideoState } from '../page.ts'

// Runs inside the Netflix page, where its player can be reached.
function seekNetflix(ms: number) {
  type Player = { seek(ms: number): void }
  type Api = { getAllPlayerSessionIds(): string[]; getVideoPlayerBySessionId(id: string): Player }
  const api = (window as unknown as { netflix?: { appContext: { state: { playerApp: { getAPI(): { videoPlayer: Api } } } } } }).netflix
    ?.appContext.state.playerApp.getAPI().videoPlayer
  const id = api?.getAllPlayerSessionIds().find((s) => s.startsWith('watch'))
  if (api && id) api.getVideoPlayerBySessionId(id).seek(ms)
}

/** Follows the video in this window's active tab. */
export function useTab(onControl: (state: VideoState) => void) {
  const [video, setVideo] = useState<VideoState | null>(null)
  const port = useRef<chrome.runtime.Port | null>(null)
  const control = useRef(onControl)
  control.current = onControl

  useEffect(() => {
    let tab = -1
    let closed = false

    function attach(tabId: number, retry = true) {
      const p = chrome.tabs.connect(tabId)
      port.current = p
      p.onMessage.addListener((m: FromPage) => {
        if (port.current !== p) return
        if (m.type === 'netflix-seek')
          void chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', func: seekNetflix, args: [m.time * 1000] })
        else {
          setVideo(m.state)
          if (m.type === 'control') control.current(m.state)
        }
      })
      p.onDisconnect.addListener(() => {
        void chrome.runtime.lastError
        if (port.current !== p) return
        port.current = null
        setVideo(null)
        // A tab from before the extension was installed has no script yet. Pages we may not touch just fail.
        if (retry)
          chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] }).then(
            () => !closed && tab === tabId && !port.current && attach(tabId, false),
            () => {},
          )
      })
    }
    async function follow() {
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (closed || active?.id === undefined) return
      tab = active.id
      const old = port.current
      port.current = null
      old?.disconnect()
      setVideo(null)
      attach(tab)
    }
    const updated = (id: number, info: { status?: string }) => {
      if (id === tab && info.status === 'complete' && !port.current) void follow()
    }
    const activated = () => void follow()
    chrome.tabs.onActivated.addListener(activated)
    chrome.tabs.onUpdated.addListener(updated)
    void follow()
    return () => {
      closed = true
      chrome.tabs.onActivated.removeListener(activated)
      chrome.tabs.onUpdated.removeListener(updated)
      port.current?.disconnect()
      port.current = null
    }
  }, [])

  const tell = useCallback((message: ToPage) => port.current?.postMessage(message), [])
  return { video, tell }
}
