import { nextArrival } from '../../hooks/arrivals'
import { FRAME_MS } from '../../hooks/motion'
import { HEIGHT, WIDTH } from '../../hooks/pixels'
import { createTracker, isResting } from './activity'
import { findComposer, inStatusText, isSession, isStopControl, observedAttributes, readSignals } from './claude'
import { createDebug } from './debug'
import { positionCanvas } from './placement'
import { createRenderer } from './renderer'
import { createScene } from './scene'

declare const DIAGNOSTICS: boolean

// How soon after being told to stop a response has to end to count as stopped, in milliseconds.
const stopsWithin = 3000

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
  let renderer: ReturnType<typeof createRenderer> = null
  let scene = createScene()
  let session = ''
  let arrival: number | undefined
  let stoppedAt = -Infinity
  let isBusy = false
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let anchor: HTMLElement | null = null
  let tracker = createTracker()
  let timer = 0
  let frame = 0
  const resize = new ResizeObserver(schedule)
  const mutations = new MutationObserver(records => {
    if (!records.some(({ type, target }) => type === 'characterData' ? inStatusText(target)
      : target !== canvas && !debug?.root.contains(target))) return
    // Steps also come and go while the tab is in the background, where nothing is drawn.
    if (isSession()) debug?.collect()
    schedule()
  })

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(update)
  }

  function pause() {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    frame = 0
    renderer?.pause()
  }

  function update(now: number) {
    frame = 0
    if (document.hidden) return pause()
    const inSession = isSession()
    const current = inSession ? findComposer() : null
    if (anchor !== current) {
      resize.disconnect()
      anchor = current
      renderer?.pause()
      if (anchor) resize.observe(anchor)
    }
    // The page may replace the message box at any time. Only another session has him turn up again.
    if (anchor && session !== location.pathname) {
      session = location.pathname
      arrival = nextArrival(arrival)
      scene = createScene({ isWatched: () => document.hasFocus(), arrives: arrival })
      renderer?.pause()
      renderer = createRenderer(canvas, FRAME_MS, scene.frame)
      tracker = createTracker()
    }
    if (!canvas.isConnected) document.body.append(canvas)
    if (!anchor || !positionCanvas(canvas, anchor) || !renderer) {
      canvas.hidden = true
      pause()
      report(!inSession ? 'not in a session' : !anchor ? 'no unique composer' : renderer ? 'no room' : 'canvas unavailable')
      return
    }
    const signals = readSignals(anchor)
    // For when the page doesn't say how it ended.
    if (now - stoppedAt < stopsWithin) signals.ending ??= 'stopped'
    const { activity, delay } = tracker.update(signals, now)
    isBusy = !isResting(activity)
    report(activity)
    renderer.show(activity, motion.matches)
    clearTimeout(timer)
    if (delay !== null) timer = window.setTimeout(schedule, delay)
  }

  function resetTurn() {
    tracker = createTracker()
    schedule()
  }

  mutations.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true,
    attributeFilter: observedAttributes,
  })
  const listeners = new AbortController()
  const { signal } = listeners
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
    if (event.button !== 0 || canvas.hidden) return
    const { left, top, width, height } = canvas.getBoundingClientRect()
    scene.press((event.clientX - left) * WIDTH / width, (event.clientY - top) * HEIGHT / height)
  }, { capture: true, passive: true, signal })
  motion.addEventListener('change', schedule, { signal })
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
    canvas.remove()
  }, { signal })
  schedule()
}
