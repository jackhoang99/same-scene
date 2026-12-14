import type { Platform } from './protocol.ts'

/** Which video a page is showing, or null when it is not a watch page. */
export function videoFromUrl(href: string): { platform: Platform; videoId: string } | null {
  const url = new URL(href)
  if (/(^|\.)youtube\.com$/.test(url.hostname)) {
    const id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1]
    return id ? { platform: 'youtube', videoId: id } : null
  }
  if (/(^|\.)netflix\.com$/.test(url.hostname)) {
    const id = url.pathname.match(/^\/watch\/(\d+)/)?.[1]
    return id ? { platform: 'netflix', videoId: id } : null
  }
  return null
}
