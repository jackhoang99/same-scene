import type { FormEvent } from 'react'
import { limits } from '../../shared/protocol.ts'
import type { Settings } from './useSettings.ts'

export function SettingsForm({ settings, save, done, first }: {
  settings: Settings
  save: (s: Partial<Settings>) => void
  done?: () => void
  first?: boolean
}) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const get = (key: string) => String(data.get(key) ?? '').trim()
    save(
      first
        ? { name: get('name') }
        : { name: get('name'), code: get('code'), server: get('server').replace(/\/+$/, ''), shield: data.has('shield') },
    )
    done?.()
  }
  return (
    <form className="settings" onSubmit={submit}>
      <label>
        Your name
        <input name="name" required pattern=".*\S.*" maxLength={limits.name} defaultValue={settings.name} autoComplete="nickname" autoFocus={first} />
      </label>
      {!first && (
        <>
          <label>
            Room code
            <input name="code" maxLength={limits.code} defaultValue={settings.code} autoComplete="off" aria-describedby="code-help" />
          </label>
          <p id="code-help">Friends who type the same code get a chat of their own. Leave it empty to chat with everyone.</p>
          <label className="check">
            <input type="checkbox" name="shield" defaultChecked={settings.shield} />
            Hide messages about moments I haven’t reached
          </label>
          <label>
            Chat server
            <input name="server" type="url" required defaultValue={settings.server} />
          </label>
        </>
      )}
      <div className="actions">
        <button type="submit" className="main">{first ? 'Start chatting' : 'Save'}</button>
        {done && <button type="button" onClick={done}>Cancel</button>}
      </div>
    </form>
  )
}
