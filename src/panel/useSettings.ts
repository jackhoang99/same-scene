import { useEffect, useState } from 'react'

export type Settings = {
  token: string
  name: string
  code: string
  server: string
  /** Blur messages about moments the viewer has not reached. */
  shield: boolean
}

const defaults: Omit<Settings, 'token'> = {
  name: '',
  code: '',
  server: import.meta.env.VITE_SERVER_URL || 'http://localhost:3000',
  shield: true,
}

/** Settings live in the browser and follow every open panel. Null until they are loaded. */
export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null)
  useEffect(() => {
    void chrome.storage.local.get(null).then(async (saved) => {
      const token = (saved.token as string) || crypto.randomUUID()
      if (!saved.token) await chrome.storage.local.set({ token })
      setSettings({ ...defaults, ...saved, token })
    })
    const changed = (changes: Record<string, chrome.storage.StorageChange>) =>
      setSettings((s) => s && { ...s, ...Object.fromEntries(Object.entries(changes).map(([k, c]) => [k, c.newValue])) })
    chrome.storage.local.onChanged.addListener(changed)
    return () => chrome.storage.local.onChanged.removeListener(changed)
  }, [])
  const save = (change: Partial<Settings>) => void chrome.storage.local.set(change)
  return [settings, save] as const
}
