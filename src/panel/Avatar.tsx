const colors = ['#ffb52e', '#ff7d66', '#6fd3b0', '#8fc4ff', '#f29bc4', '#c5d86d']

const given = new Map<string, string>()

/** One colour per person, and no two people share one until they run out. */
export function colorOf(id: string): string {
  let color = given.get(id)
  if (!color) {
    let n = 0
    for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0
    const used = new Set(given.values())
    const order = colors.map((_, i) => colors[(n + i) % colors.length])
    color = order.find((c) => !used.has(c)) ?? order[0]
    given.set(id, color)
  }
  return color
}

export const Avatar = ({ id, name }: { id: string; name: string }) => (
  <span className="avatar" style={{ background: colorOf(id) }} aria-hidden="true">
    {[...name][0]?.toUpperCase()}
  </span>
)
