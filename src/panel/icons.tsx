const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const Gear = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}>
    <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
    <circle cx="16" cy="7" r="3" />
    <circle cx="8" cy="17" r="3" />
  </svg>
)
export const Send = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line} strokeWidth={2.4}>
    <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
  </svg>
)
