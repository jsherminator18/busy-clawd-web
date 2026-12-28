import type { Draft, Entry, Everyone, Step, When } from '../../types'
import { CREWS } from '../../hooks/crews'
import { clockOf, dateAt, DAY_END, DAYS, fromText, HERE, HOURS, laterFrom, laterTo, MONTHS, MOST_ENTRIES, movedDates, untilText, WEEK, WEEKDAYS, weekdayOf, whenText, skipOf } from '../../hooks/schedule'
import type { Options, Store } from './options'

// What there is on the Schedule tab of his menu and what each thing does, as in `hooks/planner.tsx` of the desktop plugin.
// `menu.ts` draws it.

type Usual = Pick<Draft, 'from' | 'to' | 'days' | 'dates' | 'which'>
const evening: Usual = { from: 36, to: 44, days: DAYS.every, which: 'every' }
const onDates = (...dates: NonNullable<When['dates']>): Usual => ({ from: 0, to: DAY_END, days: DAYS.every, dates, which: 'dates' })
/** What some teams are first scheduled for. */
const usual = new Map<string | undefined, Usual>([
  ['sleepover', { ...evening, from: 40, to: 12 }],
  ['newYear', onDates([12, 31], [1, 1])],
  ['halloween', onDates([10, 31], [10, 31])],
  ['workshop', onDates([12, 1], [12, 26])],
])
/** Those that are ready to be switched on while nothing is scheduled. */
const offered = ['sleepover', 'newYear']
const whenOf = ({ from, to, days, dates, which }: Usual): When => ({ from, to, days, ...(which === 'dates' && dates && { dates }) })
const newId = () => `${Date.now().toString(36)}-${Math.floor(Math.random() * 36 ** 6).toString(36)}`

/** Something to press. `press` may answer with the key of what the focus goes to, as what was pressed can be gone. */
export type Act = { key: string; label: string; press: () => string | void }
export type Choice = Act & { isOn: boolean }
export type Dial = { less: Act; text: string; more: Act }

const which = [['every', 'Every day'], ['week', 'Weekdays'], ['weekend', 'Weekends'], ['some', 'Some days'], ['dates', 'Dates']] as const
const whichOf = ({ days, dates }: When): Draft['which'] => dates ? 'dates'
  : (['every', 'week', 'weekend'] as const).find(one => DAYS[one].length === days.length && DAYS[one].every(day => days.includes(day))) ?? 'some'
/** On these days from now on, or on dates, which is all day at first. */
function withWhich(draft: Draft, to: Draft['which']): Draft {
  const wasDates = draft.which === 'dates'
  const today = dateAt(Date.now())
  if (to === 'dates') return { ...draft, which: to, dates: draft.dates ?? [today, today], ...(!wasDates && { from: 0, to: DAY_END }) }
  const days = to !== 'some' ? DAYS[to] : draft.days.length === 7 ? [weekdayOf(HERE.at(Date.now()).day)] : draft.days
  return { ...draft, which: to, days, ...(wasDates && draft.from === 0 && draft.to === DAY_END && { from: evening.from, to: evening.to }) }
}

/** `titleOf` is what a look is called that is no team. */
export function createPlanner(store: Store, titleOf: (everyone: Everyone) => string) {
  /** What is being added or changed. It stays while another tab is looked at. */
  let draft: Draft | undefined
  const nameOf = ({ everyone, crew }: { everyone: Everyone; crew?: string }) => (crew !== undefined && CREWS[crew]?.name) || titleOf(everyone)
  const act = (key: string, label: string, press: Act['press']): Act => ({ key, label, press })
  /** `key` is where the focus is once that is done. */
  const step = (key: string, label: string, done: Step, focus?: string) => act(key, label, () => { store.plan(done); return focus })

  function goingOn({ plan }: Options) {
    if (!plan) return { lines: [] }
    const { at, next, now: { span, isByHand, waiting: [other], skipped } } = plan
    const lines = skipped.map(({ entry, day }) => ({
      text: `${nameOf(entry)} skipped for today`,
      act: step(`plan-unskip-${entry.id}`, 'Undo', { is: 'unskipped', skip: { id: entry.id, day } }, 'plan-skip'),
    }))
    if (!span) return { lines, next: next?.then.span && `Next: ${nameOf(next.then.span.entry)} ${fromText(next.at, at)}` }
    const { entry } = span
    const name = nameOf(entry)
    const until = next ? ` until ${untilText(next.at, at)}` : ', as scheduled'
    lines.unshift(isByHand
      ? { text: `Dressed by hand${until}`, act: step('plan-back', `Back to ${name}`, { is: 'undressed' }, 'plan-skip') }
      : { text: `${name}${until}`, act: act('plan-skip', 'Skip for today', () => {
        store.plan({ is: 'skipped', skip: skipOf(span, Date.now()) })
        return `plan-unskip-${entry.id}`
      }) })
    if (!other) return { lines }
    const isByDate = entry.dates !== undefined && other.entry.dates === undefined
    return { lines, overlap: {
      text: `${nameOf(other.entry)} is on now too, but ${isByDate ? 'dates go before times of day' : `${name} is higher in the list`}.`,
      act: isByDate ? undefined : step('plan-first', `Put ${nameOf(other.entry)} first`, { is: 'first', id: other.entry.id }, 'plan-skip'),
    } }
  }

  const rowOf = (entry: Entry, { plan }: Options) => {
    const { id, isOn, everyone, crew, from, to, days, dates } = entry
    const [name, when] = [nameOf(entry), whenText(entry)]
    const { span, isByHand, skipped = [], waiting = [] } = plan?.now ?? {}
    const isIts = span?.entry.id === id
    const isIn = (all: readonly { entry: Entry }[]) => all.some(one => one.entry.id === id)
    return {
      id, name, everyone, when, isOn,
      isNow: isIts && !isByHand,
      note: isIts && isByHand ? 'dressed by hand for now' : isIn(skipped) ? 'skipped for today' : isIn(waiting) ? 'waiting' : undefined,
      flip: step(`plan-on-${id}`, `${name}, ${when}`, { is: 'switched', id, isOn: !isOn }),
      change: act(`plan-change-${id}`, 'Change', () => {
        draft = { id, look: { everyone, ...(crew !== undefined && { crew }) }, isPicking: false, which: whichOf(entry), from, to, days, ...(dates && { dates }) }
        return 'plan-save'
      }),
      remove: step(`plan-remove-${id}`, 'Remove', { is: 'gone', id }, 'plan-add'),
    }
  }

  const looksOf = (now: Draft, { everyone, favourites }: Options) => {
    const look = (key: string, name: string, one: NonNullable<Draft['look']>) => ({
      name, everyone: one.everyone,
      ...act(`look-${key}`, name, () => {
        // One that is only given another look keeps its time.
        draft = { ...now, ...(!now.look && (usual.get(one.crew) ?? evening)), look: one, isPicking: false }
        return 'plan-save'
      }),
    })
    return {
      cards: [
        look('now', 'As they are now', { everyone }),
        ...favourites.map((one, i) => look(`saved-${i}`, `★ ${titleOf(one)}`, { everyone: one })),
        ...Object.entries(CREWS).map(([crew, { name, him, minis }]) => look(crew, name, { everyone: { him, minis }, crew })),
      ],
      // Back to the time, or to the list if there is none yet.
      cancel: act('plan-cancel', 'Cancel', () => {
        draft = now.look && { ...now, isPicking: false }
        return now.look ? 'plan-another' : 'plan-add'
      }),
    }
  }

  const formOf = (now: Draft, look: NonNullable<Draft['look']>, { schedule: { entries } }: Options) => {
    const edit = (key: string, label: string, how: () => Partial<Draft>) => act(`plan-${key}`, label, () => { draft = { ...now, ...how() } })
    const hour = (end: 'from' | 'to', title: string) => {
      const by = (more: number) => () => ({ [end]: (end === 'from' ? laterFrom : laterTo)(now[end], more) })
      return { title, dials: [{ less: edit(`${end}-less`, `${title}: earlier`, by(-1)), text: clockOf(now[end]), more: edit(`${end}-more`, `${title}: later`, by(1)) }] }
    }
    const date = (end: 0 | 1, title: string) => {
      const { dates } = now
      if (now.which !== 'dates' || !dates) return []
      const dial = (unit: 'day' | 'month', text: string): Dial => {
        const by = (more: number) => () => ({ dates: movedDates(dates, end, unit, more) })
        return { less: edit(`${unit}-${end}-less`, `${title}: ${unit} before`, by(-1)), text, more: edit(`${unit}-${end}-more`, `${title}: ${unit} after`, by(1)) }
      }
      const [month, day] = dates[end]
      return [{ title, dials: [dial('month', MONTHS[month - 1]), dial('day', String(day))] }]
    }
    return {
      name: nameOf(look), everyone: look.everyone, when: whenText(whenOf(now)),
      which: which.map(([one, title]): Choice => ({ ...edit(`which-${one}`, title, () => withWhich(now, one)), isOn: one === now.which })),
      weekdays: now.which !== 'some' ? [] : WEEK.map((day): Choice => ({
        ...edit(`day-${day}`, WEEKDAYS[day], () => {
          const others = now.days.filter(one => one !== day)
          // There is always one left.
          return { days: others.length === now.days.length ? [...now.days, day] : others.length ? others : now.days }
        }),
        isOn: now.days.includes(day),
      })),
      dates: [...date(0, 'From'), ...date(1, 'To')],
      parts: HOURS.map(([title, from, to]): Choice => ({ ...edit(`hours-${from}`, title, () => ({ from, to })), isOn: now.from === from && now.to === to })),
      hours: [hour('from', 'From'), hour('to', 'To')],
      another: act('plan-another', 'Another look', () => { draft = { ...now, isPicking: true }; return 'plan-cancel' }),
      save: act('plan-save', 'Save', () => {
        const id = now.id ?? newId()
        draft = undefined
        store.plan({ is: 'put', entry: { ...whenOf(now), id, isOn: entries.find(one => one.id === id)?.isOn ?? true, ...look } })
        return 'plan-add'
      }),
      cancel: act('plan-cancel', 'Cancel', () => { draft = undefined; return 'plan-add' }),
    }
  }

  return {
    /** Leaves what is being added or changed. */
    leave() { draft = undefined },
    /** Everything there is to show. While something is being added or changed, that is instead of the list. */
    now(options: Options) {
      const { entries } = options.schedule
      return {
        ...goingOn(options),
        offers: entries.length ? [] : offered.flatMap(crew => {
          const time = usual.get(crew)
          if (!Object.hasOwn(CREWS, crew) || !time) return []
          const { name, him, minis } = CREWS[crew]
          const [everyone, when] = [{ him, minis }, whenOf(time)]
          return [{ name, everyone, when: whenText(when), ...act(`plan-offer-${crew}`, name, () => {
            store.plan({ is: 'put', entry: { ...when, id: newId(), isOn: true, everyone, crew } })
            return 'plan-add'
          }) }]
        }),
        rows: entries.map(entry => rowOf(entry, options)),
        add: entries.length >= MOST_ENTRIES ? undefined : act('plan-add', '+ Add', () => {
          draft = { ...evening, id: newId(), isPicking: true }
          return 'plan-cancel'
        }),
        looks: draft?.isPicking ? looksOf(draft, options) : undefined,
        form: draft?.look && !draft.isPicking ? formOf(draft, draft.look, options) : undefined,
      }
    },
  }
}
