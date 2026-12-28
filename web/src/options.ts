import type { Everyone, Movement } from '../../types'
import { MOST_HELPERS } from '../../hooks/pixels'
import { IDLE } from '../../hooks/idles'
import { chosenFrom, tickedOf } from '../../hooks/repertoire'
import type { Chosen } from '../../hooks/repertoire'
import { isInSeason, seasonEdge } from '../../hooks/schedule'
import { everyoneFrom, favouritesFrom, NOBODY } from '../../hooks/wardrobe'

/** What is kept of what was picked in his menu. */
type Kept = {
  /** What they wear, or nothing at all if nobody ever picked that. */
  everyone?: Everyone
  favourites: readonly Everyone[]
  /** How many minis there may be beside him, however much room there is. */
  most: number
  movement: Movement
  /** Whether a clock shows when there is usage again. */
  hasClock: boolean
  /** Which of his animations were ticked or unticked. */
  chosen: Chosen
}
/** The same as it counts now. */
export type Options = Kept & { everyone: Everyone; isUnpicked: boolean; /** What is ticked, but for what isn't for this time of year. */ inSeason: Chosen }

const storageKey = 'busy-clawd-web'
/** What he has on from the first to the 30th of December, until something is picked. */
export const seasonal: Everyone = { ...NOBODY, him: { hat: 'santa' } }
/** He only shivers in December, January, and February, unless there is nothing else he may do. */
export const wintry = 'shiver'
const isWinter = (now: number) => [11, 0, 1].includes(new Date(now).getMonth())
const inSeason = (chosen: Chosen, now: number): Chosen =>
  isWinter(now) || !tickedOf(IDLE, chosen).some(({ id }) => id !== wintry) ? chosen : { ...chosen, [`${IDLE.id}/${wintry}`]: false }
/** The season is looked at this often at least, as a timer stands still while the computer sleeps. */
const looksEvery = 3_600_000

/** Only what there is to pick, whatever was kept: it may come from another version, or from something else on the page. */
export function keptFrom(kept: unknown): Kept {
  const { everyone, favourites, most, movement, hasClock, chosen } = Object(kept) as Record<string, unknown>
  return {
    ...(Object(everyone) === everyone && { everyone: everyoneFrom(everyone) }),
    favourites: favouritesFrom(favourites),
    most: most === 0 || most === 1 ? most : MOST_HELPERS,
    movement: movement === 'always' ? 'always' : 'system',
    hasClock: hasClock === true,
    chosen: chosenFrom(chosen),
  }
}

/** What was picked, kept in this browser. `changed` hears of every change, also one made in another tab or by the season. */
export function createOptions(changed: () => void, signal: AbortSignal) {
  const load = (): Kept => {
    try {
      return keptFrom(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
    } catch {
      return keptFrom(null)
    }
  }
  let kept = load()
  const work = (): Options => ({
    ...kept,
    everyone: kept.everyone ?? (isInSeason(Date.now()) ? seasonal : NOBODY),
    isUnpicked: kept.everyone === undefined,
    inSeason: inSeason(kept.chosen, Date.now()),
  })
  let now = work()
  const update = () => {
    now = work()
    changed()
  }

  window.addEventListener('storage', event => {
    // Without a key all of it was cleared.
    if (event.key !== null && event.key !== storageKey) return
    kept = load()
    update()
  }, { signal })

  let timer = 0
  const watchSeason = () => {
    const next = work()
    if (next.everyone !== now.everyone || JSON.stringify(next.inSeason) !== JSON.stringify(now.inSeason)) update()
    const at = Date.now()
    timer = Number(setTimeout(watchSeason, Math.min(looksEvery, Math.max(1000, seasonEdge(at) - at))))
  }
  watchSeason()
  signal.addEventListener('abort', () => clearTimeout(timer))

  return {
    now: () => now,
    change(some: Partial<Kept>) {
      kept = keptFrom({ ...kept, ...some })
      try {
        localStorage.setItem(storageKey, JSON.stringify(kept))
      } catch { /* It still counts until the page is reloaded. */ }
      update()
    },
  }
}
export type Store = ReturnType<typeof createOptions>
