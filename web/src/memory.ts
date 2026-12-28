/** What he did last, by its `id`, so that he does something else the next time, also after a reload or in another tab. */
export type Memory = { last: (what: Kind) => string | undefined; keep: (what: Kind, id: string) => void }
type Kind = 'arrival' | 'spent'

// Not with what was picked in his menu, which other tabs draw anew with every change.
const storageKey = 'busy-clawd-web-last'

export function createMemory(): Memory {
  let own: Partial<Record<Kind, unknown>> = {}
  const load = () => {
    try {
      own = { ...own, ...Object(JSON.parse(localStorage.getItem(storageKey) ?? 'null')) }
    } catch { /* Then he only knows what he did on this page. */ }
    return own
  }
  return {
    last(what) {
      const id = load()[what]
      return typeof id === 'string' ? id : undefined
    },
    keep(what, id) {
      const { arrival, spent } = load()
      own = { arrival, spent, [what]: id }
      try {
        localStorage.setItem(storageKey, JSON.stringify(own))
      } catch { /* The same. */ }
    },
  }
}
