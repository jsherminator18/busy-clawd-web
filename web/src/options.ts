import type { Everyone, Look, Step, Timetable } from '../../types'
import { MOST_HELPERS } from '../../hooks/pixels'
import { IDLE } from '../../hooks/idles'
import { chosenFrom, tickedOf } from '../../hooks/repertoire'
import type { Chosen } from '../../hooks/repertoire'
import { hasPlans, HERE, isInSeason, nextAt, nextEdge, seasonEdge, stepped, timetableFrom, wearsAt } from '../../hooks/schedule'
import type { Now } from '../../hooks/schedule'
import { everyoneFrom, favouritesFrom, isSameEveryone, isSameLook, NOBODY } from '../../hooks/wardrobe'

/** As the system has it, until something else is picked. */
type Movement = 'system' | 'always' | 'never'
export const isMoving = (movement: Movement, isReduced: boolean): boolean => movement === 'system' ? !isReduced : movement === 'always'
/** Picking what the system says anyway has him follow it again. */
export const movementFor = (isOn: boolean, isReduced: boolean): Movement => isOn === !isReduced ? 'system' : isOn ? 'always' : 'never'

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
  /** What they wear by the clock or the calendar. */
  schedule: Timetable
}
/** The same as it counts now. */
export type Options = Kept & {
  /** What they have on: what is scheduled, or else what was picked, or else what goes with the season. */
  everyone: Everyone
  /** What is ticked, but for what isn't for this time of year. */
  inSeason: Chosen
  /** What of the schedule is on at that moment, and what comes next. There is none of it without a schedule. */
  plan?: { at: number; now: Now; next?: { at: number; then: Now } }
}

const storageKey = 'busy-clawd-web'
/** What he has on from the first to the 30th of December, until something is picked. */
export const seasonal: Everyone = { ...NOBODY, him: { hat: 'santa' } }
/** He only shivers in December, January, and February, unless there is nothing else he may do. */
export const wintry = 'shiver'
const isWinter = (now: number) => [11, 0, 1].includes(new Date(now).getMonth())
const inSeason = (chosen: Chosen, now: number): Chosen =>
  isWinter(now) || !tickedOf(IDLE, chosen).some(({ id }) => id !== wintry) ? chosen : { ...chosen, [`${IDLE.id}/${wintry}`]: false }
/** The clock is looked at this often at least, as a timer stands still while the computer sleeps. */
export const looksEvery = 60_000

/** Only what there is to pick, whatever was kept: it may come from another version, or from something else on the page. */
export function keptFrom(kept: unknown): Kept {
  const { everyone, favourites, most, movement, hasClock, chosen, schedule } = Object(kept) as Record<string, unknown>
  return {
    ...(Object(everyone) === everyone && { everyone: everyoneFrom(everyone) }),
    favourites: favouritesFrom(favourites),
    most: most === 0 || most === 1 ? most : MOST_HELPERS,
    movement: movement === 'always' || movement === 'never' ? movement : 'system',
    hasClock: hasClock === true,
    chosen: chosenFrom(chosen),
    schedule: timetableFrom(schedule),
  }
}

/** What was picked, kept in this browser. `changed` hears of every change, also one made in another tab or by the clock. */
export function createOptions(changed: () => void, signal: AbortSignal) {
  const load = (): Kept => {
    let text: string | null
    try {
      text = localStorage.getItem(storageKey)
    } catch {
      // Without storage there is only what was picked on this page.
      return kept
    }
    try {
      return keptFrom(JSON.parse(text ?? 'null'))
    } catch {
      return keptFrom(null)
    }
  }
  let kept = keptFrom(null)
  kept = load()
  const work = (at: number): Options => {
    const { schedule } = kept
    const plan = hasPlans(schedule) ? { at, now: wearsAt(schedule, at), next: nextAt(schedule, at) } : undefined
    return {
      ...kept,
      everyone: plan?.now.everyone ?? kept.everyone ?? (isInSeason(at) ? seasonal : NOBODY),
      inSeason: inSeason(kept.chosen, at),
      ...(plan && { plan }),
    }
  }
  /** What there is to see of it that changes with time. With the day in it, the menu doesn't say "tomorrow" after midnight. */
  const seen = ({ everyone, inSeason, plan }: Options) => JSON.stringify([everyone, inSeason, plan &&
    [HERE.at(plan.at).day, plan.now.isByHand, plan.next?.at, ...[plan.now.span, ...plan.now.waiting, ...plan.now.skipped].map(span => span?.entry.id)]])
  let now = work(Date.now())
  let timer = 0
  /** Looks at the clock now, and again when something begins or ends. */
  const look = () => {
    clearTimeout(timer)
    const before = seen(now)
    // Read only once, or what changes in between would be missed.
    const at = Date.now()
    now = work(at)
    timer = Number(setTimeout(() => { if (look()) changed() }, Math.min(looksEvery, Math.max(1, Math.min(seasonEdge(at), nextEdge(kept.schedule, at)) - at))))
    return seen(now) !== before
  }
  const update = () => {
    look()
    changed()
  }

  window.addEventListener('storage', event => {
    // Without a key all of it was cleared.
    if (event.key !== null && event.key !== storageKey) return
    kept = load()
    update()
  }, { signal })
  // A page that was left and is gone back to didn't hear of other tabs meanwhile.
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return
    kept = load()
    update()
  }, { signal })

  look()
  signal.addEventListener('abort', () => clearTimeout(timer))

  const change = (some: Partial<Omit<Kept, 'everyone'>> & { everyone?: Everyone | undefined }) => {
    kept = keptFrom({ ...kept, ...some })
    try {
      localStorage.setItem(storageKey, JSON.stringify(kept))
    } catch { /* It still counts until the page is reloaded. */ }
    update()
  }
  const after = (step: Step) => timetableFrom(stepped(kept.schedule, step))

  return {
    now: () => now,
    change,
    /** Forgets everything that was ever picked, also the favourites and the schedule. */
    reset: () => change({ ...keptFrom(null), everyone: undefined }),
    /**
     * Has them wear something else, worked out from what they have on. The hat of the season goes with the first thing that is
     * picked, unless that is this very hat. Over something scheduled it counts until that is over. A single thing that is put on
     * over a scheduled look goes again with that look.
     */
    wear(how: (now: Everyone) => Everyone, isThing = false) {
      // Time may have passed since it was last looked at.
      look()
      const isUnpicked = kept.everyone === undefined
      const own = kept.everyone ?? NOBODY
      const next = how(now.everyone)
      const span = now.plan?.now.span
      if (!span) return change({ everyone: isUnpicked && next.him.hat === seasonal.him.hat ? how(own) : next })
      const unlessTheirs = (look: Look, was: Look, to: Look) => isSameLook(look, was) ? to : was
      const picked = isThing ? everyoneFrom({
        him: unlessTheirs(now.everyone.him, own.him, next.him),
        minis: own.minis.map((was, i) => unlessTheirs(now.everyone.minis[i], was, next.minis[i])),
      }) : how(own)
      const isOwn = isSameEveryone(picked, next) || !isSameEveryone(picked, own) || (isUnpicked && !isThing)
      change({
        ...(isOwn && { everyone: picked }),
        schedule: after({ is: 'dressed', byHand: { id: span.entry.id, day: span.day, everyone: next } }),
      })
    },
    /** Does something to the schedule. What is new, changed, or switched on counts at once if it is on now, whatever they were dressed in by hand. */
    plan(step: Step) {
      if (step.is !== 'put' && step.is !== 'switched') return change({ schedule: after(step) })
      const id = step.is === 'put' ? step.entry.id : step.id
      const then = after({ ...step, isNow: true })
      change({ schedule: wearsAt(then, Date.now()).span?.entry.id === id ? then : after(step) })
    },
  }
}
export type Store = ReturnType<typeof createOptions>
