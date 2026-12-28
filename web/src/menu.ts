import type { Everyone, Look, Shown } from '../../types'
import { CREWS } from '../../hooks/crews'
import { MOST_HELPERS } from '../../hooks/pixels'
import { asItCame, tick, tickedOf, tickNone, tickOnly } from '../../hooks/repertoire'
import { isTwelve } from '../../hooks/spent'
import { everyoneFrom, isSameEveryone, isSameLook, NOBODY, NOTHING, WARDROBE } from '../../hooks/wardrobe'
import { isMoving, movementFor } from './options'
import type { Options, Store } from './options'
import { paintPicture, photo, portrait, shelves } from './pictures'
import type { Picture } from './pictures'
import { createPlanner } from './planner'
import type { Act, Choice, Dial } from './planner'

// Laid out as the wardrobe of the desktop plugin in `hooks/window.tsx`, `hooks/playbill.tsx`, and `hooks/planner.tsx`.
const sides = ['Outfits', 'Animations'] as const
const tabs = [['favourites', 'Favourites'], ['crews', 'Teams'], ['sets', 'Sets'], ['hat', 'Hats'], ['clothes', 'Clothes'], ['accessory', 'Accessories'], ['schedule', 'Schedule']] as const
type Tab = typeof tabs[number][0]
const parts = [['everyone', 'Everyone'], ['him', 'Just Clawd'], ['minis', 'Just the minis']] as const
const slots = ['hat', 'clothes', 'accessory'] as const
const nameOf = (who: number) => who === 0 ? 'Clawd' : `Mini ${who}`
const isForAll = (tab: Tab) => tab === 'favourites' || tab === 'crews'

const lookOf = ({ him, minis }: Everyone, who: number): Look => who === 0 ? him : minis[who - 1]
const withLook = ({ him, minis }: Everyone, who: number, look: Look): Everyone =>
  everyoneFrom({ him: who === 0 ? look : him, minis: minis.map((one, i) => i === who - 1 ? look : one) })
const thingsIn = (look: Look) => slots.flatMap(slot => look[slot] === undefined ? [] : [WARDROBE[slot][look[slot]].name])
const teams = Object.entries(CREWS).map(([id, { name, him, minis }]) => ({ id, name, everyone: everyoneFrom({ him, minis }) }))
/** What a saved look is called: the team it is, or else what he has on. */
const titleOf = (everyone: Everyone) =>
  teams.find(team => isSameEveryone(team.everyone, everyone))?.name ?? (thingsIn(everyone.him).slice(0, 2).join(', ') || 'Just the minis')
/** Every different look in the teams for him or for a mini. A team whose minis aren't all alike has its number on each. */
function setsFor(who: number) {
  const seen: Look[] = []
  return teams.flatMap(({ id, name, everyone: { him, minis } }) => {
    const looks = (who === 0 ? [him] : minis).filter(look => !seen.some(one => isSameLook(one, look)) && seen.push(look))
    return looks.map((look, i) => ({ key: `set-${id}-${i}`, name: looks.length > 1 ? `${name} ${i + 1}` : name, look }))
  })
}

/** Times as the browser has them: 20:00, or 8:00 PM. */
const isBy12 = isTwelve()
const timed = (text: string) => !isBy12 ? text
  : text.replace(/\b(\d\d):(\d\d)\b/g, (_, hour, minute) => `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`)

const dark = { colorScheme: 'dark', back: '#1f1e1d', line: '#4a4a46', text: '#f4f1ea', soft: '#b5b2a8', on: '#d97757' }
const light: typeof dark = { colorScheme: 'light', back: '#faf9f5', line: '#d9d6cc', text: '#1f1e1d', soft: '#5f5d56', on: '#b9532f' }

/** Whether the page is dark where he stands. It has its own setting for that, which can differ from the system's. */
function isDark(anchor: Element | null): boolean {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  for (let element = anchor; element && context; element = element.parentElement) {
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = 'transparent'
    context.fillStyle = getComputedStyle(element).backgroundColor
    context.fillRect(0, 0, 1, 1)
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data
    if (alpha > 127) return red * 0.3 + green * 0.59 + blue * 0.11 < 128
  }
  return matchMedia('(prefers-color-scheme: dark)').matches
}

/** The menu that a right-click on him opens: what they wear, what he does, and the settings. */
export function createMenu(store: Store, reducedMotion: MediaQueryList) {
  // In a tree of its own the styles of the page don't get at it. The page's rules may forbid style sheets, so it has none.
  const root = document.createElement('div')
  root.dataset.busyClawdMenu = ''
  const tree = root.attachShadow({ mode: 'open' })
  let colors = dark
  let side: typeof sides[number] = 'Outfits'
  let tab: Tab = 'crews'
  let part: Shown['part'] = 'everyone'
  let who = 0
  const open = new Set<string>()
  const planner = createPlanner(store, titleOf)
  let returnTo: Element | null = null

  type Child = Node | string
  type Style = Partial<CSSStyleDeclaration>
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, style: Style, ...children: Child[]) => {
    const element = document.createElement(tag)
    Object.assign(element.style, style)
    element.append(...children)
    return element
  }
  /** Drawing someone takes a moment, and there are many of them, so each is only worked out once. */
  const drawn = new Map<string, Picture>()
  const picture = (key: string, draw: () => Picture, isFaded = false) => {
    const what = drawn.get(key) ?? draw()
    if (drawn.size > 600) drawn.clear()
    drawn.set(key, what)
    const canvas = make('canvas', { display: 'block', maxWidth: '100%', flex: '0 0 auto', opacity: isFaded ? '.35' : '1' })
    canvas.setAttribute('aria-hidden', 'true')
    paintPicture(canvas, what)
    return canvas
  }
  const person = (look: Look, one: number, view: Parameters<typeof portrait>[2], size: number) =>
    picture(JSON.stringify([slots.map(slot => look[slot]), one, view, size]), () => portrait(look, one, view, size))
  const everyoneIn = (everyone: Everyone, size = 1.5, isFaded = false) =>
    picture(JSON.stringify([size, ...[everyone.him, ...everyone.minis].map(look => slots.map(slot => look[slot]))]), () => photo(everyone, size), isFaded)

  /** `key` is what the focus finds it by again once everything is drawn anew. */
  const button = (key: string, press: () => void, isOn: boolean | undefined, style: Style, ...children: Child[]) => {
    const element = make('button', {
      font: 'inherit', color: isOn === false ? colors.soft : colors.text, background: 'none', border: '0', borderRadius: '6px',
      padding: '2px 4px', margin: '0', cursor: 'pointer', ...style,
    }, ...children)
    element.type = 'button'
    element.dataset.key = key
    if (isOn !== undefined) element.setAttribute('aria-pressed', String(isOn))
    element.addEventListener('click', press)
    return element
  }
  const named = <T extends HTMLElement>(element: T, name: string): T => {
    element.setAttribute('aria-label', name)
    return element
  }
  const line = (isOn: boolean, width = '100%') => make('span', { display: 'block', width, height: '2px', marginTop: '5px', background: isOn ? colors.on : 'transparent' })
  const row = (style: Style, ...children: Child[]) => make('div', { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', ...style }, ...children)
  const small = { fontSize: '12px', lineHeight: '16px' }
  const column = { display: 'flex', flexDirection: 'column', alignItems: 'center' }
  /** Only what is on has an edge to be seen. */
  const edge = (isOn: boolean) => `1px solid ${isOn ? colors.on : 'transparent'}`
  const soft = (text: string, style: Style = {}) => make('span', { color: colors.soft, ...small, ...style }, text)
  /** As many next to each other as fit, each at least this wide. */
  const grid = (least: number, ...children: Child[]) =>
    make('div', { display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(${least}px, 100%), 1fr))`, gap: '6px' }, ...children)
  const card = (key: string, name: string, press: () => void, isOn: boolean, image: Node) => button(key, press, isOn, {
    ...column, gap: '5px', padding: '7px 2px 5px', minWidth: '0',
    border: edge(isOn), borderRadius: '10px',
  }, image, make('span', { ...small, overflowWrap: 'anywhere' }, name))

  const { wear } = store
  const redraw = (change: () => void) => () => { change(); draw() }

  /** Does it, and has the focus where it belongs then. What changed the store has been drawn already. */
  const doing = ({ press }: Act) => () => {
    const before = page
    const key = press()
    if (page === before) draw()
    if (key) keyed(key)?.focus()
  }
  const plain = (key: string, name: string, press: () => void, style: Style = { color: colors.soft, ...small }) => button(key, press, undefined, style, name)
  const does = (act: Act, style?: Style) => plain(act.key, act.label, doing(act), style)
  const strong = (text: string, style: Style = {}) => make('span', { fontWeight: '600', ...style }, text)
  const boxed = (color: string) => ({ border: `1px solid ${color}`, borderRadius: '8px', padding: '4px 14px' })
  const schedule = ({ overlap, next, offers, rows, add, looks, form }: ReturnType<typeof planner.now>): Node => {
    if (looks) {
      return make('div', {}, row({ marginBottom: '8px', gap: '2px 12px', alignItems: 'baseline' }, strong('Which look?'), does(looks.cancel)),
        grid(134, ...looks.cards.map(look => card(look.key, look.name, doing(look), false, everyoneIn(look.everyone)))))
    }
    if (form) {
      const choice = (one: Choice, name = one.label) => named(button(one.key, doing(one), one.isOn,
        { padding: '3px 9px', borderRadius: '8px', border: edge(one.isOn), fontWeight: one.isOn ? '600' : '400' }, name), one.label)
      const turn = (one: Act, sign: string) => named(button(one.key, doing(one), undefined, { ...boxed(colors.line), padding: '2px 9px' }, sign), one.label)
      const dials = ({ title, dials: all }: { title: string; dials: Dial[] }) => row({ alignItems: 'center', gap: '4px 12px' }, soft(title, { width: '32px' }),
        ...all.map(({ less, text, more }) => make('div', { display: 'flex', alignItems: 'center', gap: '4px' }, turn(less, '−'),
          strong(timed(text), { minWidth: /^[A-Z]/.test(text) ? '78px' : text.length > 2 ? '66px' : '24px', textAlign: 'center' }), turn(more, '+'))))
      return make('div', { ...column, gap: '10px' },
        everyoneIn(form.everyone, 2),
        make('div', { ...column, textAlign: 'center' }, strong(form.name), make('span', { color: colors.soft }, timed(form.when)), does(form.another)),
        row({}, ...form.which.map(one => choice(one))),
        ...form.weekdays.length ? [row({}, ...form.weekdays.map(one => choice(one, one.label.slice(0, 3))))] : [],
        ...form.dates.map(dials),
        row({}, ...form.parts.map(one => choice(one))),
        row({ gap: '6px 20px' }, ...form.hours.map(dials)),
        row({ gap: '8px', marginTop: '4px' },
          does(form.save, { ...boxed(colors.on), background: colors.on, color: '#ffffff', fontWeight: '600' }),
          does(form.cancel, boxed(colors.line))))
    }
    return make('div', {},
      ...rows.length ? [] : [row({ color: colors.soft, textAlign: 'center', marginBottom: '8px' }, 'Dress them by the clock or the calendar. When the time is over they change back.')],
      row({ gap: '6px' }, ...offers.map(offer => {
        const one = card(offer.key, offer.name, doing(offer), false, everyoneIn(offer.everyone))
        one.append(soft(timed(offer.when)))
        return one
      })),
      ...rows.map(({ name, everyone, when, isOn, isNow, note, flip, change, remove }) => {
        const toggle = named(button(flip.key, doing(flip), undefined, {
          flex: '0 0 auto', display: 'flex', boxSizing: 'border-box', width: '34px', height: '20px', padding: '3px', borderRadius: '10px',
          justifyContent: isOn ? 'flex-end' : 'flex-start', background: isOn ? colors.on : '#8a8780',
        }, make('span', { width: '14px', height: '14px', borderRadius: '7px', background: '#ffffff' })), timed(flip.label))
        toggle.setAttribute('role', 'switch')
        toggle.setAttribute('aria-checked', String(isOn))
        return make('div', {
          display: 'flex', alignItems: 'center', gap: '12px', padding: '6px 10px', marginBottom: '6px',
          border: `1px solid ${isNow ? colors.on : colors.line}`, borderRadius: '10px',
        }, everyoneIn(everyone, 1, !isOn),
        make('div', { flex: '1', minWidth: '0' }, strong(name, { display: 'block', color: isOn ? colors.text : colors.soft }),
          soft(timed(when) + (note ? ` (${note})` : ''), { display: 'block' }),
          row({ justifyContent: 'flex-start', gap: '0 8px', marginLeft: '-4px' }, named(does(change), `Change ${name}`), named(does(remove), `Remove ${name}`))),
        toggle)
      }),
      make('div', { ...column, gap: '6px', marginTop: '10px', textAlign: 'center' },
        ...overlap ? [row({ alignItems: 'baseline', gap: '0 8px' }, soft(overlap.text), ...overlap.act ? [does(overlap.act, small)] : [])] : [],
        ...next ? [soft(timed(next))] : [],
        add ? does(add, boxed(colors.line)) : soft('There is no room for more.')))
  }

  const cards = ({ everyone, favourites }: Options, plans: ReturnType<typeof planner.now>): Node => {
    const look = lookOf(everyone, who)
    const forAll = (key: string, name: string, all: Everyone) => card(key, name, () => wear(now => ({
      him: part === 'minis' ? now.him : all.him, minis: part === 'him' ? now.minis : all.minis,
    })), isSameEveryone(all, everyone), everyoneIn(all))
    if (tab === 'favourites') {
      return favourites.length ? grid(134, ...favourites.map((one, i) => forAll(`favourite-${i}`, titleOf(one), one)))
        : row({ color: colors.soft }, 'None yet. Dress them up and press ☆ Save this look.')
    }
    if (tab === 'crews') return grid(134, ...teams.map(({ id, name, everyone: all }) => forAll(`team-${id}`, name, all)))
    if (tab === 'sets') {
      return grid(84, ...setsFor(who).map(({ key, name, look: set }) =>
        card(key, name, () => wear(now => withLook(now, who, set)), isSameLook(set, look), person(set, who, 'all', 2))))
    }
    if (tab === 'schedule') return schedule(plans)
    const slot = tab
    return grid(84, ...Object.entries(WARDROBE[slot]).map(([id, { name }]) =>
      card(`${slot}-${id}`, name, () => wear(now => withLook(now, who, { ...lookOf(now, who), [slot]: lookOf(now, who)[slot] === id ? undefined : id }), true), look[slot] === id,
        person({ [slot]: id }, who, slot === 'hat' ? 'head' : 'rest', 2))))
  }

  const outfits = (options: Options): Child[] => {
    const { everyone, favourites } = options
    const look = lookOf(everyone, who)
    const isBare = isSameEveryone(everyone, NOBODY)
    const plans = planner.now(options)
    const isSaved = favourites.some(one => isSameEveryone(one, everyone))
    const seat = (one: number) => {
      const wears = lookOf(everyone, one)
      return named(button(`who-${one}`, redraw(() => { who = one }), one === who, { ...column, padding: '2px 0' },
        person(wears, one, one === 0 ? 'wide' : 'all', one === 0 ? 2.5 : 1.5), line(one === who, one === 0 ? '60px' : '30px')),
      `${nameOf(one)}: ${thingsIn(wears).join(', ') || 'nothing on'}`)
    }
    return [
      row({ alignItems: 'flex-end' }, seat(0), row({ alignItems: 'flex-end' }, ...everyone.minis.map((_, i) => seat(i + 1)))),
      row({ marginTop: '8px', gap: '0 8px', textAlign: 'center' }, strong(nameOf(who)),
        make('span', { color: colors.soft }, thingsIn(look).join(', ') || 'nothing on')),
      ...plans.lines.map(({ text, act }) => row({ marginTop: '4px', gap: '0 8px', alignItems: 'baseline', textAlign: 'center' }, make('span', { color: colors.on }, timed(text)), does(act))),
      row({ marginTop: '4px', gap: '2px 12px', minHeight: '20px' }, ...isBare ? [] : [
        plain('star', isSaved ? '★ Remove from favourites' : '☆ Save this look', () => store.change({
          favourites: isSaved ? favourites.filter(one => !isSameEveryone(one, everyone)) : [everyone, ...favourites],
        })),
        ...isSameLook(look, NOTHING) ? [] : [plain('undress', `Undress ${who === 0 ? 'Clawd' : `mini ${who}`}`, () => wear(now => withLook(now, who, NOTHING)))],
        plain('undress-all', 'Undress everyone', () => wear(() => NOBODY)),
      ]),
      row({ margin: '10px 0', gap: '2px 1px' }, ...tabs.map(([id, name]) =>
        button(`tab-${id}`, redraw(() => { tab = id }), id === tab, { padding: '4px 6px 0', fontWeight: '500' }, name, line(id === tab)))),
      ...isForAll(tab) && (tab === 'crews' || favourites.length) ? [
        row({ marginBottom: '8px', gap: '2px 10px' }, ...parts.map(([id, name]) =>
          button(`for-${id}`, redraw(() => { part = id }), id === part, { ...small, fontWeight: id === part ? '600' : '400' }, name))),
      ] : [],
      cards(options, plans),
    ]
  }

  const setting = <T extends string | number>(title: string, options: readonly (readonly [T, string])[], now: T, choose: (to: T) => void) =>
    row({ gap: '2px 10px', alignItems: 'baseline', marginBottom: '4px' }, soft(title), ...options.map(([is, name]) =>
      named(button(`${title}-${is}`, () => choose(is), is === now, { ...small, fontWeight: is === now ? '600' : '400' }, name), `${title}: ${name}`)))

  const tickBox = (isOn: boolean) => {
    const box = make('span', {
      flex: '0 0 auto', boxSizing: 'border-box', width: '14px', height: '14px', borderRadius: '4px', textAlign: 'center', font: 'bold 11px/13px system-ui, sans-serif',
      color: '#ffffff', background: isOn ? colors.on : 'transparent', border: isOn ? '0' : '1.5px solid #8a8780',
    }, isOn ? '✓' : '')
    box.setAttribute('aria-hidden', 'true')
    return box
  }

  const animations = ({ chosen, most, movement, hasClock }: Options): Child[] => [
    setting('Minis beside him', [[MOST_HELPERS, 'Up to five'], [1, 'One'], [0, 'None']], most, to => store.change({ most: to })),
    setting('Clock when out of usage', [['off', 'Off'], ['on', 'On']], hasClock ? 'on' : 'off', to => store.change({ hasClock: to === 'on' })),
    setting('Movement', [['off', 'Off'], ['on', 'On']], isMoving(movement, reducedMotion.matches) ? 'on' : 'off',
      to => store.change({ movement: movementFor(to === 'on', reducedMotion.matches) })),
    row({ marginBottom: '12px', textAlign: 'center' },
      ...reducedMotion.matches ? [soft('Animations are off on your computer, so this starts out off.', { fontSize: '11px' })] : []),
    ...shelves.map(({ kind, picture: draws, least = 94 }) => {
      const ticked = tickedOf(kind, chosen)
      const isOpen = open.has(kind.id)
      const only = ticked.length === 1 && kind.turns.length > 1 ? ticked[0] : undefined
      const shot = (which: number, isFaded: boolean) => picture(`${kind.id}/${which}`, () => draws(which), isFaded)
      const change = (next: Options['chosen']) => store.change({ chosen: next })
      const icon = shot(Math.max(0, kind.turns.indexOf(ticked[0])), ticked.length === 0)
      Object.assign(icon.style, { width: 'auto', height: '34px' })
      const fold = button(`kind-${kind.id}`, redraw(() => { if (!open.delete(kind.id)) open.add(kind.id) }), undefined, {
        display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '6px 10px', textAlign: 'left',
      },
      make('span', { color: colors.soft, width: '10px' }, isOpen ? '▾' : '▸'),
      make('span', { width: '62px', display: 'flex', justifyContent: 'center' }, icon),
      make('span', { flex: '1', minWidth: '0' }, strong(kind.title, { display: 'block' }),
        soft(only ? `Every time: ${only.name}` : kind.when, only && { color: colors.on })),
      soft(`${ticked.length} of ${kind.turns.length}`))
      fold.setAttribute('aria-expanded', String(isOpen))
      const all = (key: string, name: string, next: Options['chosen']) =>
        named(plain(`${key}-${kind.id}`, name, () => change(next)), `${name}: ${kind.title}`)
      const note = ticked.length === 0 ? kind.without : only && !kind.mayBeNone ? 'One always stays ticked.' : undefined
      return make('div', { border: `1px solid ${colors.line}`, borderRadius: '10px', marginBottom: '6px' }, fold, ...isOpen ? [
        make('div', { padding: '0 8px 8px' },
          row({ justifyContent: 'flex-start', alignItems: 'baseline', gap: '2px 10px', marginBottom: '4px' },
            all('all', kind.turns.some(({ isExtra }) => isExtra) ? 'As it came' : 'All', asItCame(kind, chosen)),
            ...kind.mayBeNone ? [all('none', 'None', tickNone(kind, chosen))] : [], ...note ? [soft(note)] : []),
          grid(least, ...kind.turns.map((turn, which) => {
            const isOn = ticked.includes(turn)
            return make('div', {
              ...column, minWidth: '0', padding: '4px 0',
              border: edge(turn === only), borderRadius: '10px',
            },
            button(`turn-${turn.id}`, () => change(tick(kind, turn, chosen)), isOn, { ...column, gap: '4px', maxWidth: '100%' },
              shot(which, !isOn),
              make('span', { display: 'flex', alignItems: 'center', gap: '5px', ...small, textAlign: 'left' }, tickBox(isOn), make('span', { overflowWrap: 'anywhere' }, turn.name))),
            ...kind.turns.length > 1 ? [named(button(`only-${turn.id}`, () => change(tickOnly(kind, turn, chosen)), undefined,
              { ...small, fontSize: '11px', color: turn === only ? colors.on : colors.soft }, turn === only ? 'Every time' : 'Only this one'),
            turn === only ? `Every time: ${turn.name}` : `Only this one: ${turn.name}`)] : [])
          }))),
      ] : [])
    }),
  ]

  /** Whether he is asking if everything is to be reset. */
  let isAsking = false
  const reset = (): Node => {
    const ask = (to: boolean, focus: string) => () => { isAsking = to; return focus }
    const style = { marginTop: '14px', paddingTop: '10px', borderTop: `1px solid ${colors.line}`, textAlign: 'center', gap: '8px' } as const
    if (!isAsking) return row(style, does({ key: 'reset', label: 'Reset to default', press: ask(true, 'reset-cancel') }))
    return row({ ...style, alignItems: 'center' },
      soft('This clears their outfits, your favourites, the schedule, and all settings. It can’t be undone.', { flex: '1 0 100%' }),
      does({ key: 'reset-all', label: 'Reset everything', press: () => {
        isAsking = false
        planner.leave()
        store.reset()
        return 'reset'
      } }, boxed(colors.on)),
      does({ key: 'reset-cancel', label: 'Cancel', press: ask(false, 'reset') }, boxed(colors.line)))
  }

  let page: HTMLElement | undefined
  const keyed = (key?: string) => [...tree.querySelectorAll<HTMLElement>('[data-key]')].find(one => one.dataset.key === key)
  /** Draws it all anew, but keeps the focus and, on the same side, how far down it was. */
  const draw = (isSameSide = true) => {
    if (!root.isConnected) return
    const key = (tree.activeElement as HTMLElement | null)?.dataset.key
    const top = isSameSide ? page?.scrollTop ?? 0 : 0
    const options = store.now()
    page = make('div', { overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px', flex: '1 1 auto', minHeight: '0' },
      row({ marginBottom: '12px' }, make('div', { display: 'flex', gap: '2px', border: `1px solid ${colors.line}`, borderRadius: '10px' },
        ...sides.map(name => button(`side-${name}`, () => { side = name; isAsking = false; draw(false) }, side === name,
          { padding: '4px 16px', fontWeight: '500', borderRadius: '9px', border: edge(side === name) }, name)))),
      ...side === 'Outfits' ? outfits(options) : animations(options), reset())
    const next = named(make('div', {
      display: 'flex', flexDirection: 'column', boxSizing: 'border-box', width: '100%', height: '100%', overflow: 'hidden',
      font: '13px/18px system-ui, sans-serif', color: colors.text, background: colors.back, colorScheme: colors.colorScheme,
      border: `1px solid ${colors.line}`, borderRadius: '12px', boxShadow: '0 8px 30px rgba(0, 0, 0, .35)', outline: 'none',
    },
    make('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 8px 7px 14px', borderBottom: `1px solid ${colors.line}`, flex: '0 0 auto' },
      strong('Clawd’s wardrobe'), named(button('close', () => hide(), undefined, { padding: '3px 8px' }, '✕'), 'Close')),
    page), 'Clawd’s wardrobe')
    next.setAttribute('role', 'dialog')
    next.tabIndex = -1
    tree.replaceChildren(next)
    page.scrollTop = top
    if (key || !isSameSide) (keyed(key) ?? next).focus({ preventScroll: true })
  }

  /** Right above him, or over him where there is no room for that. */
  const place = (him: DOMRect) => {
    const { clientWidth, clientHeight } = document.documentElement
    const width = Math.min(480, clientWidth - 16)
    const above = him.top - 16
    const isAbove = above >= 320
    const height = Math.min(640, isAbove ? above : clientHeight - 16)
    Object.assign(root.style, {
      position: 'fixed', zIndex: '2147483647', width: `${width}px`, height: `${height}px`,
      left: `${Math.max(8, Math.min(him.right - width, clientWidth - width - 8))}px`,
      top: `${isAbove ? him.top - 8 - height : Math.max(8, clientHeight - 8 - height)}px`,
    })
  }

  let listeners: AbortController | undefined
  function show(him: DOMRect, whom: number, anchor: Element | null, focused: Element | null) {
    who = whom
    side = 'Outfits'
    isAsking = false
    // A mini that was clicked is there to be dressed.
    if (whom > 0 && (isForAll(tab) || tab === 'schedule')) tab = 'sets'
    colors = isDark(anchor) ? dark : light
    returnTo = focused
    place(him)
    document.body.append(root)
    listeners?.abort()
    listeners = new AbortController()
    const { signal } = listeners
    window.addEventListener('pointerdown', event => { if (event.target !== root) hide(false) }, { capture: true, signal })
    window.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return
      // It only closes this. To the page it would mean to stop Claude.
      event.preventDefault()
      event.stopImmediatePropagation()
      hide()
    }, { capture: true, signal })
    draw(false)
  }
  function hide(isFocusReturned = true) {
    listeners?.abort()
    const hadFocus = document.activeElement === root
    root.remove()
    tree.replaceChildren()
    drawn.clear()
    if (isFocusReturned && hadFocus && returnTo instanceof HTMLElement) returnTo.focus({ preventScroll: true })
    returnTo = null
  }
  // What is pressed in here is not for the page, which has shortcuts of its own.
  for (const type of ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'click', 'contextmenu']) {
    root.addEventListener(type, event => event.stopPropagation())
  }

  return { root, show, hide, place, draw: () => draw(), isOpen: () => root.isConnected }
}
