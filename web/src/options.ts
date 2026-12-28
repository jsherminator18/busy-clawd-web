import type { Everyone, Movement } from '../../types'
import { MOST_HELPERS } from '../../hooks/pixels'
import { chosenFrom } from '../../hooks/repertoire'
import type { Chosen } from '../../hooks/repertoire'
import { everyoneFrom, favouritesFrom } from '../../hooks/wardrobe'

/** Everything that can be picked in his menu. */
export type Options = {
  everyone: Everyone
  favourites: readonly Everyone[]
  /** How many minis there may be beside him, however much room there is. */
  most: number
  movement: Movement
  /** Which of his animations were ticked or unticked. */
  chosen: Chosen
}

const storageKey = 'busy-clawd-web'

/** Only what there is to pick, whatever was kept: it may come from another version, or from something else on the page. */
export function optionsFrom(kept: unknown): Options {
  const { everyone, favourites, most, movement, chosen } = Object(kept) as Record<string, unknown>
  return {
    everyone: everyoneFrom(everyone),
    favourites: favouritesFrom(favourites),
    most: most === 0 || most === 1 ? most : MOST_HELPERS,
    movement: movement === 'always' ? 'always' : 'system',
    chosen: chosenFrom(chosen),
  }
}

/** What was picked, kept in this browser. `changed` hears of every change, also one made in another tab. */
export function createOptions(changed: () => void, signal: AbortSignal) {
  const load = (): Options => {
    try {
      return optionsFrom(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
    } catch {
      return optionsFrom(null)
    }
  }
  let now = load()
  window.addEventListener('storage', event => {
    // Without a key all of it was cleared.
    if (event.key !== null && event.key !== storageKey) return
    now = load()
    changed()
  }, { signal })

  return {
    now: () => now,
    change(some: Partial<Options>) {
      now = optionsFrom({ ...now, ...some })
      try {
        localStorage.setItem(storageKey, JSON.stringify(now))
      } catch { /* It still counts until the page is reloaded. */ }
      changed()
    },
  }
}
export type Store = ReturnType<typeof createOptions>
