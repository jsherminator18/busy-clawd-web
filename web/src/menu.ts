import type { Everyone, Look } from '../../types'
import { CREWS } from '../../hooks/crews'
import { MOST_HELPERS } from '../../hooks/pixels'
import { asItCame, tick, tickedOf, tickNone, tickOnly } from '../../hooks/repertoire'
import { everyoneFrom, isSameEveryone, NOBODY, WARDROBE } from '../../hooks/wardrobe'
import type { Options, Store } from './options'
import { paintPicture, portrait, shelves } from './pictures'
import type { Picture } from './pictures'

const tabs = ['Teams', 'Outfit', 'Animations', 'Settings'] as const
type Tab = typeof tabs[number]
const slots = [['hat', 'Hats'], ['clothes', 'Clothes'], ['accessory', 'Extras']] as const
type Slot = typeof slots[number][0]
const seats = [0, 1, 2, 3, 4, 5]
const nameOf = (who: number) => who === 0 ? 'Clawd' : `Mini ${who}`

const lookOf = ({ him, minis }: Everyone, who: number): Look => who === 0 ? him : minis[who - 1]
const withLook = ({ him, minis }: Everyone, who: number, look: Look): Everyone =>
  everyoneFrom({ him: who === 0 ? look : him, minis: minis.map((one, i) => i === who - 1 ? look : one) })

const dark = { colorScheme: 'dark', back: '#262624', card: '#30302e', line: '#4a4a46', text: '#f4f1ea', soft: '#b5b2a8', on: '#d97757', onText: '#1f1e1d' }
const light: typeof dark = { colorScheme: 'light', back: '#faf9f5', card: '#ffffff', line: '#d9d6cc', text: '#1f1e1d', soft: '#5f5d56', on: '#b9532f', onText: '#ffffff' }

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
  let tab: Tab = 'Teams'
  let slot: Slot = 'hat'
  let who = 0
  let openShelf = ''
  let returnTo: Element | null = null

  type Child = Node | string
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, style: Partial<CSSStyleDeclaration>, ...children: Child[]) => {
    const element = document.createElement(tag)
    Object.assign(element.style, style)
    element.append(...children)
    return element
  }
  const picture = (what: Picture) => {
    const canvas = make('canvas', { display: 'block', maxWidth: '100%' })
    canvas.setAttribute('aria-hidden', 'true')
    paintPicture(canvas, what)
    return canvas
  }
  /** `key` is what the focus finds it by again once everything is drawn anew. */
  const button = (key: string, press: () => void, isOn: boolean | undefined, style: Partial<CSSStyleDeclaration>, ...children: Child[]) => {
    const element = make('button', {
      font: 'inherit', color: isOn ? colors.onText : colors.text, background: isOn ? colors.on : colors.card,
      border: `1px solid ${isOn ? colors.on : colors.line}`, borderRadius: '8px', padding: '4px 10px', cursor: 'pointer', ...style,
    }, ...children)
    element.type = 'button'
    element.dataset.key = key
    if (isOn !== undefined) element.setAttribute('aria-pressed', String(isOn))
    element.addEventListener('click', press)
    return element
  }
  /** One with a picture. Those that are on have a thick edge, as a picture is hard to make out on a colored background. */
  const card = (key: string, name: string, press: () => void, isOn: boolean, ...pictures: Picture[]) => {
    const element = button(key, press, isOn, {
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: '4px', padding: '6px 4px', minWidth: '0',
      color: colors.text, background: colors.card, boxShadow: isOn ? `inset 0 0 0 1px ${colors.on}` : 'none',
    }, make('span', { display: 'flex', alignItems: 'flex-end', justifyContent: 'center', maxWidth: '100%' }, ...pictures.map(picture)),
    make('span', { fontSize: '12px', lineHeight: '15px', overflowWrap: 'anywhere' }, name))
    return element
  }
  const row = (...children: Child[]) => make('div', { display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }, ...children)
  const grid = (columns: number, ...children: Child[]) =>
    make('div', { display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: '6px', marginBottom: '10px' }, ...children)
  const heading = (text: string) => make('h3', { font: 'inherit', fontWeight: '600', margin: '0 0 6px' }, text)
  const hint = (text: string) => make('p', { margin: '0 0 10px', color: colors.soft, fontSize: '12px', lineHeight: '16px' }, text)

  const wear = (everyone: Everyone) => store.change({ everyone })

  const teams = ({ everyone, favourites }: Options): Child[] => {
    const isSaved = favourites.some(one => isSameEveryone(one, everyone))
    const isBare = isSameEveryone(everyone, NOBODY)
    const pair = ({ him, minis }: Everyone) => [portrait(minis[0], 1), portrait(him, 0)]
    return [
      row(
        button('nothing', () => wear(NOBODY), undefined, {}, 'Take everything off'),
        ...isBare ? [] : [button('save', () => store.change({
          favourites: isSaved ? favourites.filter(one => !isSameEveryone(one, everyone)) : [everyone, ...favourites],
        }), isSaved, {}, isSaved ? '★ Saved' : '☆ Save this look')],
      ),
      ...favourites.length ? [
        heading('Favourites'),
        grid(2, ...favourites.map((one, i) => card(`favourite-${i}`, `Favourite ${i + 1}`, () => wear(one), isSameEveryone(one, everyone), ...pair(one)))),
      ] : [],
      heading('Teams'),
      grid(2, ...Object.entries(CREWS).map(([id, crew]) => {
        const all = everyoneFrom(crew)
        return card(`team-${id}`, crew.name, () => wear(all), isSameEveryone(all, everyone), ...pair(all))
      })),
    ]
  }

  const outfit = ({ everyone }: Options): Child[] => {
    const look = lookOf(everyone, who)
    return [
      grid(6, ...seats.map(seat => {
        const element = card(`who-${seat}`, nameOf(seat), () => { who = seat; draw() }, seat === who, portrait(lookOf(everyone, seat), seat))
        element.setAttribute('aria-label', nameOf(seat))
        return element
      })),
      row(...slots.map(([id, name]) => button(`slot-${id}`, () => { slot = id; draw() }, slot === id, {}, name))),
      grid(4,
        card('none', 'Nothing', () => wear(withLook(everyone, who, { ...look, [slot]: undefined })), look[slot] === undefined, portrait({}, who)),
        ...Object.entries(WARDROBE[slot]).map(([id, { name }]) =>
          card(`thing-${id}`, name, () => wear(withLook(everyone, who, { ...look, [slot]: look[slot] === id ? undefined : id })), look[slot] === id,
            portrait({ [slot]: id }, who)))),
    ]
  }

  const animations = ({ chosen }: Options): Child[] => shelves.filter(({ kind }) => kind.turns.length > 1 || kind.mayBeNone).flatMap(({ kind, picture }) => {
    const ticked = tickedOf(kind, chosen)
    const isOpen = openShelf === kind.id
    const fold = button(`shelf-${kind.id}`, () => { openShelf = isOpen ? '' : kind.id; draw() }, undefined, {
      display: 'flex', justifyContent: 'space-between', width: '100%', marginBottom: '8px', padding: '8px 10px', fontWeight: '600',
    }, `${isOpen ? '▾' : '▸'} ${kind.title}`, make('span', { color: colors.soft, fontWeight: '400' }, `${ticked.length} of ${kind.turns.length}`))
    fold.setAttribute('aria-expanded', String(isOpen))
    if (!isOpen) return [fold]
    const change = (next: Options['chosen']) => store.change({ chosen: next })
    const only = ticked.length === 1 ? ticked[0] : undefined
    return [
      fold,
      hint(ticked.length === 0 ? kind.without ?? '' : only && !kind.mayBeNone ? `${kind.when}. One always stays on.` : `${kind.when}. Pick the ones he may do.`),
      row(
        button(`all-${kind.id}`, () => change(asItCame(kind, chosen)), undefined, {}, 'All'),
        ...kind.mayBeNone ? [button(`none-${kind.id}`, () => change(tickNone(kind, chosen)), undefined, {}, 'None')] : [],
      ),
      grid(3, ...kind.turns.map((turn, which) => make('div', { display: 'flex', flexDirection: 'column', gap: '3px', minWidth: '0' },
        card(`turn-${turn.id}`, turn.name, () => change(tick(kind, turn, chosen)), ticked.includes(turn), picture(which)),
        ...kind.turns.length > 1 ? [button(`only-${turn.id}`, () => change(tickOnly(kind, turn, chosen)), only === turn, { fontSize: '11px', padding: '1px 4px' }, 'Only this')] : [],
      ))),
    ]
  })

  const settings = ({ most, movement }: Options): Child[] => [
    heading('Minis beside him'),
    row(...([[MOST_HELPERS, 'Up to five'], [1, 'One'], [0, 'None']] as const).map(([many, name]) =>
      button(`most-${many}`, () => store.change({ most: many }), most === many, {}, name))),
    heading('Movement'),
    row(...([['system', 'Follow the system'], ['always', 'Always']] as const).map(([which, name]) =>
      button(`movement-${which}`, () => store.change({ movement: which }), movement === which, {}, name))),
    hint('With Always he moves even if animations are turned off on your computer.'),
    hint('What you pick is kept in this browser only.'),
  ]
  const pages: Record<Tab, (options: Options) => Child[]> = { Teams: teams, Outfit: outfit, Animations: animations, Settings: settings }

  let panel: HTMLElement | undefined
  let page: HTMLElement | undefined
  /** Draws it all anew, but keeps the focus and, on the same page, how far down it was. */
  const draw = (isSamePage = true) => {
    if (!root.isConnected) return
    const key = (tree.activeElement as HTMLElement | null)?.dataset.key
    const top = isSamePage ? page?.scrollTop ?? 0 : 0
    page = make('div', { overflowY: 'auto', overscrollBehavior: 'contain', padding: '10px 12px', flex: '1 1 auto', minHeight: '0' }, ...pages[tab](store.now()))
    const close = button('close', hide, undefined, { border: '0', background: 'none', padding: '4px 8px' }, '✕')
    close.setAttribute('aria-label', 'Close')
    const next = make('div', {
      display: 'flex', flexDirection: 'column', boxSizing: 'border-box', width: '100%', height: '100%', overflow: 'hidden',
      font: '13px/18px system-ui, sans-serif', color: colors.text, background: colors.back, colorScheme: colors.colorScheme,
      border: `1px solid ${colors.line}`, borderRadius: '12px', boxShadow: '0 8px 30px rgba(0, 0, 0, .35)',
    },
    make('div', { display: 'flex', gap: '4px', padding: '8px', borderBottom: `1px solid ${colors.line}`, flex: '0 0 auto' },
      ...tabs.map(name => button(`tab-${name}`, () => { tab = name; draw(false) }, tab === name, { padding: '4px 9px' }, name)),
      make('span', { flex: '1' }), close),
    page)
    next.setAttribute('role', 'dialog')
    next.setAttribute('aria-label', 'Clawd’s menu')
    next.tabIndex = -1
    next.style.outline = 'none'
    tree.replaceChildren(next)
    panel = next
    page.scrollTop = top
    if (key) ([...tree.querySelectorAll<HTMLElement>('[data-key]')].find(one => one.dataset.key === key) ?? next).focus({ preventScroll: true })
  }

  /** Right above him, or over him where there is no room for that. */
  const place = (him: DOMRect) => {
    const { clientWidth, clientHeight } = document.documentElement
    const width = Math.min(380, clientWidth - 16)
    const above = him.top - 16
    const isAbove = above >= 260
    const height = Math.min(480, isAbove ? above : clientHeight - 16)
    Object.assign(root.style, {
      position: 'fixed', zIndex: '2147483647', width: `${width}px`, height: `${height}px`,
      left: `${Math.max(8, Math.min(him.right - width, clientWidth - width - 8))}px`,
      top: `${isAbove ? him.top - 8 - height : Math.max(8, clientHeight - 8 - height)}px`,
    })
  }

  let listeners: AbortController | undefined
  function show(him: DOMRect, whom: number, anchor: Element | null, focused: Element | null) {
    who = whom
    // A mini that was clicked is there to be dressed.
    if (whom > 0) tab = 'Outfit'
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
    panel?.focus({ preventScroll: true })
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
