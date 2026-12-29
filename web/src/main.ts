import { ARRIVALS, nextArrival } from '../../hooks/arrivals'
import { FRAME_MS } from '../../hooks/motion'
import { createCrew, createTracker, isResting } from './activity'
import { composerColumn, findComposer, findGround, inStatusText, isScrolledAway, isSession, isStopControl, observedAttributes, readCrew, readNotice, readSignals, readUsage } from './claude'
import { createDebug } from './debug'
import { createMenu } from './menu'
import { createMemory } from './memory'
import { createOptions, isMoving, looksEvery } from './options'
import { isCovered, positionCanvas } from './placement'
import { createRenderer } from './renderer'
import { createScene } from './scene'
import { createUsage } from './usage'

declare const DIAGNOSTICS: boolean

// How soon after being told to stop a response has to end to count as stopped, in milliseconds.
const stopsWithin = 3000
// How long the page can still show the previous session after moving to another one.
const opensWithin = 3000
// How often the page is read while it changes. Text can stream in with every frame.
const readEvery = 100

if (location.origin === 'https://claude.ai' && window.top === window &&
    !document.querySelector('canvas[data-busy-clawd]')) {
  mount()
}

function mount() {
  const debug = DIAGNOSTICS ? createDebug() : null
  const report = (state: string) => debug?.report(state)
  report('started')
  const canvas = document.createElement('canvas')
  canvas.dataset.busyClawd = ''
  canvas.setAttribute('aria-hidden', 'true')
  canvas.hidden = true
  document.body.append(canvas)
  const listeners = new AbortController()
  const { signal } = listeners
  const options = createOptions(() => {
    scene.pick()
    renderer?.refresh()
    menu.draw()
    schedule()
  }, signal)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const menu = createMenu(options, motion)
  const picked = () => {
    const { everyone, most, inSeason } = options.now()
    return { everyone, most, chosen: inSeason }
  }
  /** What had the focus before the last press, which takes it from the message box. */
  let focused: Element | null = null
  let renderer: ReturnType<typeof createRenderer> = null
  let scene = createScene()
  let session = ''
  let stoppedAt = -Infinity
  let openedAt = -Infinity
  let readAt = -Infinity
  let readTimer = 0
  let isBusy = false
  let anchor: HTMLElement | null = null
  let tracker = createTracker()
  let crewTracker = createCrew()
  const usage = createUsage()
  const memory = createMemory()
  let resetsAt: number | undefined
  let timer = 0
  let frame = 0
  const resize = new ResizeObserver(schedule)
  const mutations = new MutationObserver(records => {
    if (!records.some(({ type, target }) => type === 'characterData' ? inStatusText(target)
      : target !== canvas && target !== menu.root && !debug?.root.contains(target))) return
    // Steps also come and go while the tab is in the background, where nothing is drawn.
    if (isSession()) debug?.collect()
    if (!readTimer && !document.hidden) {
      readTimer = window.setTimeout(schedule, Math.max(0, readAt + readEvery - performance.now()))
    }
  })

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(update)
  }

  function pause() {
    clearTimeout(timer)
    clearTimeout(readTimer)
    cancelAnimationFrame(frame)
    frame = readTimer = 0
    renderer?.pause()
  }

  function update(now: number) {
    clearTimeout(readTimer)
    frame = readTimer = 0
    readAt = now
    if (document.hidden) return pause()
    const inSession = isSession()
    const current = inSession ? findComposer() : null
    if (anchor !== current) {
      resize.disconnect()
      anchor = current
      renderer?.pause()
      if (anchor) {
        resize.observe(anchor)
        const column = composerColumn(anchor)
        if (column) resize.observe(column)
      }
    }
    // The page may replace the message box at any time. Only another session has him turn up again.
    if (anchor && session !== location.pathname) {
      session = location.pathname
      openedAt = now
      const arrival = nextArrival(memory.last('arrival'), options.now().chosen)
      if (arrival !== undefined) memory.keep('arrival', ARRIVALS[arrival].id)
      scene = createScene({ isWatched: () => document.hasFocus(), arrives: arrival, picked, memory, resetsAt: () => options.now().hasClock ? resetsAt : undefined })
      renderer?.pause()
      renderer = createRenderer(canvas, FRAME_MS, scene.frame)
      tracker = createTracker()
      crewTracker = createCrew()
    }
    if (!canvas.isConnected) document.body.append(canvas)
    const room = anchor && positionCanvas(canvas, anchor, findGround(anchor))
    if (!anchor || room === null || !renderer) {
      canvas.hidden = true
      menu.hide()
      pause()
      report(!inSession ? 'not in a session' : !anchor ? 'no unique composer' : renderer ? 'no room' : 'canvas unavailable')
      return
    }
    if (menu.isOpen()) menu.place(canvas.getBoundingClientRect())
    const seen = readCrew()
    const read = readSignals(anchor)
    if (now - openedAt < opensWithin) {
      // Whatever ends right after he turns up was probably going on in the previous session.
      if (!seen) crewTracker = createCrew()
      if (!read.generating) tracker = createTracker()
    }
    const { crew, delay: crewDelay } = crewTracker.update(seen, now, readNotice(), !seen && (read.step === 'waiting' || isScrolledAway()))
    const clockTime = Date.now()
    const { spent, until } = usage.update(readUsage(), clockTime)
    // His clock moves on even if nothing on the page does.
    if (until !== undefined) renderer.refresh()
    resetsAt = until
    const signals = { ...read, spent, agents: crew.agents }
    // For when the page doesn't say how it ended.
    if (now - stoppedAt < stopsWithin) signals.ending ??= 'stopped'
    const { activity, delay } = tracker.update(signals, now)
    isBusy = !isResting(activity)
    report(activity + (crew.agents ? ` + ${crew.agents} agents` : '') + (crew.hasShell ? ' + background command' : crew.shellEnd ? ` + command ${crew.shellEnd}` : ''))
    renderer.show(activity, !isMoving(options.now().movement, motion.matches), crew, room)
    clearTimeout(timer)
    const next = Math.min(delay ?? Infinity, crewDelay ?? Infinity,
      until === undefined || !spent ? Infinity : Math.min(looksEvery, until - clockTime))
    if (next < Infinity) timer = window.setTimeout(schedule, next)
  }

  function resetTurn() {
    tracker = createTracker()
    schedule()
  }

  mutations.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true,
    attributeFilter: observedAttributes,
  })
  for (const event of ['transitionend', 'animationend', 'scroll']) {
    document.addEventListener(event, schedule, { capture: true, signal })
  }
  document.addEventListener('click', event => {
    if (isBusy && isStopControl(event.target)) stoppedAt = performance.now()
  }, { capture: true, signal })
  document.addEventListener('keydown', event => {
    if (isBusy && event.key === 'Escape') stoppedAt = performance.now()
  }, { capture: true, signal })
  // He only watches for clicks. They still go to whatever is behind him.
  document.addEventListener('pointerdown', event => {
    focused = document.activeElement
    if (event.button !== 0 || canvas.hidden || event.target === menu.root) return
    const { left, top } = canvas.getBoundingClientRect()
    scene.press(event.clientX - left, event.clientY - top)
  }, { capture: true, passive: true, signal })
  // Only on what is painted of him. Everywhere else, and with Shift, the browser's own menu opens as always.
  document.addEventListener('contextmenu', event => {
    if (event.shiftKey || canvas.hidden || event.target === menu.root) return
    const him = canvas.getBoundingClientRect()
    const who = scene.whoIsAt(event.clientX - him.left, event.clientY - him.top)
    if (who === undefined || !anchor || isCovered(canvas, anchor, event.clientX, event.clientY)) return
    event.preventDefault()
    event.stopPropagation()
    menu.show(him, who, anchor, focused)
  }, { capture: true, signal })
  motion.addEventListener('change', () => {
    menu.draw()
    schedule()
  }, { signal })
  window.addEventListener('resize', schedule, { signal })
  window.addEventListener('popstate', resetTurn, { signal })
  window.addEventListener('pageshow', resetTurn, { signal })
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : schedule(), { signal })
  window.addEventListener('pagehide', event => {
    pause()
    if (event.persisted) return
    listeners.abort()
    mutations.disconnect()
    resize.disconnect()
    debug?.root.remove()
    menu.hide(false)
    canvas.remove()
  }, { signal })
  schedule()
}
