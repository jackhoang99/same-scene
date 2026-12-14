import { useRef, useState } from 'react'
import type { VideoState } from '../page.ts'
import { Chat } from './Chat.tsx'
import { Gear } from './icons.tsx'
import { SettingsForm } from './SettingsForm.tsx'
import { Timeline } from './Timeline.tsx'
import { useRoom } from './useRoom.ts'
import { useSettings } from './useSettings.ts'
import type { Settings } from './useSettings.ts'
import { useTab } from './useTab.ts'

export function App() {
  const [settings, save] = useSettings()
  if (!settings) return null
  if (!settings.name)
    return (
      <main className="welcome">
        <img src="icons/icon128.png" alt="" width="72" height="72" />
        <h1>Watch it together, wherever you are</h1>
        <p>Open a video on YouTube or Netflix and chat with everyone else who has it on.</p>
        <SettingsForm settings={settings} save={save} first />
      </main>
    )
  return <Room settings={settings} save={save} />
}

function names(list: string[]) {
  return new Intl.ListFormat('en').format(list.length > 3 ? [...list.slice(0, 2), `${list.length - 2} others`] : list)
}

function Room({ settings, save }: { settings: Settings; save: (s: Partial<Settings>) => void }) {
  const moved = useRef<(v: VideoState) => void>(() => {})
  const { video, tell } = useTab((v) => moved.current(v))
  const room = useRoom(settings, video, tell)
  moved.current = room.moved
  const [open, setOpen] = useState(false)

  const others = room.viewers.filter((v) => v.id !== room.you)
  const inSync = others.filter((v) => v.synced)
  const seek = (time: number) => tell({ type: 'seek', time })

  if (open)
    return (
      <main className="welcome">
        <h1>Settings</h1>
        <SettingsForm settings={settings} save={save} done={() => setOpen(false)} />
      </main>
    )

  return (
    <main className="room">
      <header>
        <h1>{video ? video.title || 'Loading the title' : 'Watch & Chat'}</h1>
        <button type="button" className="icon" aria-label="Settings" onClick={() => setOpen(true)}>
          <Gear />
        </button>
        {video && room.status === 'open' && (
          <p>
            {others.length ? `${names(others.map((v) => v.name))} ${others.length === 1 ? 'is' : 'are'} here too` : 'Only you are here so far'}
            {settings.code && <span className="code">Room {settings.code}</span>}
          </p>
        )}
      </header>

      {!video ? (
        <div className="empty">
          <h2>No video in this tab</h2>
          <p>Open something on YouTube or Netflix and its chat shows up here.</p>
        </div>
      ) : room.status === 'offline' ? (
        <div className="empty" role="status">
          <h2>Can’t reach the chat server</h2>
          <p>
            Trying {settings.server} again every few seconds. If that address is wrong, change it in settings.
          </p>
          <button type="button" className="main" onClick={() => setOpen(true)}>
            Open settings
          </button>
        </div>
      ) : (
        <>
          <Timeline video={video} viewers={room.viewers} you={room.you} items={room.items} seek={seek} />
          <div className="sync">
            <p>
              {!room.synced
                ? inSync.length
                  ? `${names(inSync.map((v) => v.name))} ${inSync.length === 1 ? 'is' : 'are'} watching in sync`
                  : 'Share play, pause and skip'
                : inSync.length
                  ? `In sync with ${names(inSync.map((v) => v.name))}`
                  : 'Waiting for someone to join you'}
            </p>
            <button type="button" aria-pressed={room.synced} disabled={room.status !== 'open' || video.live} onClick={room.toggleSync}>
              {room.synced ? 'Stop syncing' : 'Watch in sync'}
            </button>
          </div>
          <Chat
            key={`${video.platform}:${video.videoId}:${settings.code}`}
            items={room.items}
            you={room.you}
            video={video}
            shield={settings.shield}
            loading={room.status === 'connecting'}
            error={room.error}
            say={room.say}
            seek={seek}
          />
        </>
      )}
    </main>
  )
}
