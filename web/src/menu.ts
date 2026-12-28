import type { Everyone, Look, Shown } from '../../types'
import { CREWS } from '../../hooks/crews'
import { MOST_HELPERS } from '../../hooks/pixels'
import { asItCame, tick, tickedOf, tickNone, tickOnly } from '../../hooks/repertoire'
import { everyoneFrom, isSameEveryone, isSameLook, NOBODY, NOTHING, WARDROBE } from '../../hooks/wardrobe'
import { seasonal } from './options'
import type { Options, Store } from './options'
import { paintPicture, photo, portrait, shelves } from './pictures'
import type { Picture } from './pictures'

// Laid out as the wardrobe of the desktop plugin in `hooks/window.tsx` and `hooks/playbill.tsx`, but for its schedule.
const sides = ['Outfits', 'Animations'] as const
const tabs = [['favourites', 'Favourites'], ['crews', 'Teams'], ['sets', 'Sets'], ['hat', 'Hats'], ['clothes', 'Clothes'], ['accessory', 'Accessories']] as const
type Tab = typeof tabs[number][0]
const parts = [['everyone', 'Everyone'], ['him', 'Just Clawd'], ['minis', 'Just the minis']] as const
const slots = ['hat', 'clothes', 'accessory'] as const
const seats = [0, 1, 2, 3, 4, 5]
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
export function createMenu(store: Store) {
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
  const everyoneIn = (everyone: Everyone) =>
    picture(JSON.stringify([everyone.him, ...everyone.minis].map(look => slots.map(slot => look[slot]))), () => photo(everyone, 1.5))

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
  const soft = (text: string, style: Style = {}) => make('span', { color: colors.soft, ...small, ...style }, text)
  /** As many next to each other as fit, each at least this wide. */
  const grid = (least: number, ...children: Child[]) =>
    make('div', { display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(${least}px, 100%), 1fr))`, gap: '6px' }, ...children)
  /** Only the one that is on has an edge. */
  const card = (key: string, name: string, press: () => void, isOn: boolean, image: Node) => button(key, press, isOn, {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', padding: '7px 2px 5px', minWidth: '0',
    border: `1px solid ${isOn ? colors.on : 'transparent'}`, borderRadius: '10px',
  }, image, make('span', { ...small, overflowWrap: 'anywhere' }, name))

  /** The hat of the season goes with the first thing that is picked, unless that is this very hat. */
  const wear = (how: (now: Everyone) => Everyone) => {
    const { everyone, isUnpicked } = store.now()
    const next = how(everyone)
    store.change({ everyone: isUnpicked && next.him.hat === seasonal.him.hat ? how(NOBODY) : next })
  }
  const redraw = (change: () => void) => () => { change(); draw() }

  const cards = ({ everyone, favourites }: Options): Node => {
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
    const slot = tab
    return grid(84, ...Object.entries(WARDROBE[slot]).map(([id, { name }]) =>
      card(`${slot}-${id}`, name, () => wear(now => withLook(now, who, { ...lookOf(now, who), [slot]: lookOf(now, who)[slot] === id ? undefined : id })), look[slot] === id,
        person({ [slot]: id }, who, slot === 'hat' ? 'head' : 'rest', 2))))
  }

  const outfits = (options: Options): Child[] => {
    const { everyone, favourites } = options
    const look = lookOf(everyone, who)
    const isBare = isSameEveryone(everyone, NOBODY)
    const isSaved = favourites.some(one => isSameEveryone(one, everyone))
    const seat = (one: number) => {
      const wears = lookOf(everyone, one)
      return named(button(`who-${one}`, redraw(() => { who = one }), one === who, { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '2px 0' },
        person(wears, one, one === 0 ? 'wide' : 'all', one === 0 ? 2.5 : 1.5), line(one === who, one === 0 ? '60px' : '30px')),
      `${nameOf(one)}: ${thingsIn(wears).join(', ') || 'nothing on'}`)
    }
    const plain = (key: string, name: string, press: () => void) => button(key, press, undefined, { color: colors.soft, ...small }, name)
    return [
      row({ alignItems: 'flex-end' }, seat(0), row({ alignItems: 'flex-end' }, ...seats.slice(1).map(seat))),
      row({ marginTop: '8px', gap: '0 8px', textAlign: 'center' }, make('span', { fontWeight: '600' }, nameOf(who)),
        make('span', { color: colors.soft }, thingsIn(look).join(', ') || 'nothing on')),
      row({ marginTop: '4px', gap: '2px 12px', minHeight: '20px' }, ...isBare ? [] : [
        plain('star', isSaved ? '★ Remove from favourites' : '☆ Save this look', () => store.change({
          favourites: isSaved ? favourites.filter(one => !isSameEveryone(one, everyone)) : [everyone, ...favourites],
        })),
        ...isSameLook(look, NOTHING) ? [] : [plain('undress', `Undress ${who === 0 ? 'Clawd' : `mini ${who}`}`, () => wear(now => withLook(now, who, NOTHING)))],
        plain('undress-all', 'Undress everyone', () => wear(() => NOBODY)),
      ]),
      row({ margin: '10px 0', gap: '2px 6px' }, ...tabs.map(([id, name]) =>
        button(`tab-${id}`, redraw(() => { tab = id }), id === tab, { padding: '4px 7px 0', fontWeight: '500' }, name, line(id === tab)))),
      ...isForAll(tab) && (tab === 'crews' || favourites.length) ? [
        row({ marginBottom: '8px', gap: '2px 10px' }, ...parts.map(([id, name]) =>
          button(`for-${id}`, redraw(() => { part = id }), id === part, { ...small, fontWeight: id === part ? '600' : '400' }, name))),
      ] : [],
      cards(options),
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
    setting('Movement', [['system', 'Follow the system'], ['always', 'Always']], movement, to => store.change({ movement: to })),
    row({ marginBottom: '12px', textAlign: 'center' }, soft('Always: even if animations are off on your computer', { fontSize: '11px' })),
    ...shelves.map(({ kind, picture: draws }) => {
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
      make('span', { flex: '1', minWidth: '0' }, make('span', { display: 'block', fontWeight: '600' }, kind.title),
        soft(only ? `Every time: ${only.name}` : kind.when, only && { color: colors.on })),
      soft(`${ticked.length} of ${kind.turns.length}`))
      fold.setAttribute('aria-expanded', String(isOpen))
      const all = (key: string, name: string, next: Options['chosen']) =>
        named(button(`${key}-${kind.id}`, () => change(next), undefined, { color: colors.soft, ...small }, name), `${name}: ${kind.title}`)
      const note = ticked.length === 0 ? kind.without : only && !kind.mayBeNone ? 'One always stays ticked.' : undefined
      return make('div', { border: `1px solid ${colors.line}`, borderRadius: '10px', marginBottom: '6px' }, fold, ...isOpen ? [
        make('div', { padding: '0 8px 8px' },
          row({ justifyContent: 'flex-start', alignItems: 'baseline', gap: '2px 10px', marginBottom: '4px' },
            all('all', kind.turns.some(({ isExtra }) => isExtra) ? 'As it came' : 'All', asItCame(kind, chosen)),
            ...kind.mayBeNone ? [all('none', 'None', tickNone(kind, chosen))] : [], ...note ? [soft(note)] : []),
          grid(kind.id === 'computer' ? 116 : kind.id === 'spent' ? 132 : 94, ...kind.turns.map((turn, which) => {
            const isOn = ticked.includes(turn)
            return make('div', {
              display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '0', padding: '4px 0',
              border: `1px solid ${turn === only ? colors.on : 'transparent'}`, borderRadius: '10px',
            },
            button(`turn-${turn.id}`, () => change(tick(kind, turn, chosen)), isOn, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', maxWidth: '100%' },
              shot(which, !isOn),
              make('span', { display: 'flex', alignItems: 'center', gap: '5px', ...small, textAlign: 'left' }, tickBox(isOn), make('span', { overflowWrap: 'anywhere' }, turn.name))),
            ...kind.turns.length > 1 ? [named(button(`only-${turn.id}`, () => change(tickOnly(kind, turn, chosen)), undefined,
              { ...small, fontSize: '11px', color: turn === only ? colors.on : colors.soft }, turn === only ? 'Every time' : 'Only this one'),
            turn === only ? `Every time: ${turn.name}` : `Only this one: ${turn.name}`)] : [])
          }))),
      ] : [])
    }),
  ]

  let page: HTMLElement | undefined
  /** Draws it all anew, but keeps the focus and, on the same side, how far down it was. */
  const draw = (isSameSide = true) => {
    if (!root.isConnected) return
    const key = (tree.activeElement as HTMLElement | null)?.dataset.key
    const top = isSameSide ? page?.scrollTop ?? 0 : 0
    const options = store.now()
    page = make('div', { overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px', flex: '1 1 auto', minHeight: '0' },
      row({ marginBottom: '12px' }, make('div', { display: 'flex', gap: '2px', border: `1px solid ${colors.line}`, borderRadius: '10px' },
        ...sides.map(name => button(`side-${name}`, () => { side = name; draw(false) }, side === name,
          { padding: '4px 16px', fontWeight: '500', borderRadius: '9px', border: `1px solid ${side === name ? colors.on : 'transparent'}` }, name)))),
      ...side === 'Outfits' ? outfits(options) : animations(options))
    const next = named(make('div', {
      display: 'flex', flexDirection: 'column', boxSizing: 'border-box', width: '100%', height: '100%', overflow: 'hidden',
      font: '13px/18px system-ui, sans-serif', color: colors.text, background: colors.back, colorScheme: colors.colorScheme,
      border: `1px solid ${colors.line}`, borderRadius: '12px', boxShadow: '0 8px 30px rgba(0, 0, 0, .35)', outline: 'none',
    },
    make('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 8px 7px 14px', borderBottom: `1px solid ${colors.line}`, flex: '0 0 auto' },
      make('span', { fontWeight: '600' }, 'Clawd’s wardrobe'), named(button('close', hide, undefined, { padding: '3px 8px' }, '✕'), 'Close')),
    page), 'Clawd’s wardrobe')
    next.setAttribute('role', 'dialog')
    next.tabIndex = -1
    tree.replaceChildren(next)
    page.scrollTop = top
    if (key || !isSameSide) ([...tree.querySelectorAll<HTMLElement>('[data-key]')].find(one => one.dataset.key === key) ?? next).focus({ preventScroll: true })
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
    // A mini that was clicked is there to be dressed.
    if (whom > 0 && isForAll(tab)) tab = 'sets'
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
  function hide(isFocusReturned: unknown = true) {
    listeners?.abort()
    const hadFocus = document.activeElement === root
    root.remove()
    tree.replaceChildren()
    if (isFocusReturned && hadFocus && returnTo instanceof HTMLElement) returnTo.focus({ preventScroll: true })
    returnTo = null
  }
  // What is pressed in here is not for the page, which has shortcuts of its own.
  for (const type of ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'click', 'contextmenu']) {
    root.addEventListener(type, event => event.stopPropagation())
  }

  return { root, show, hide, place, draw: () => draw(), isOpen: () => root.isConnected }
}
