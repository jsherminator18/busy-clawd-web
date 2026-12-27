import { FRAME_MS } from '../../hooks/motion'
import { createTracker } from './activity'
import { findComposer, inWorkingLine, isSession, observedAttributes, readSignals } from './claude'
import { createDebug } from './debug'
import { positionCanvas } from './placement'
import { createRenderer } from './renderer'
import { createScene } from './scene'

declare const DIAGNOSTICS: boolean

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
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let anchor: HTMLElement | null = null
  let tracker = createTracker()
  let timer = 0
  let frame = 0
  const resize = new ResizeObserver(schedule)
  const mutations = new MutationObserver(records => {
    if (!records.some(({ type, target }) => type === 'characterData' ? inWorkingLine(target)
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
      renderer = anchor ? createRenderer(canvas, FRAME_MS, createScene()) : null
      if (anchor) resize.observe(anchor)
      tracker = createTracker()
    }
    if (!canvas.isConnected) document.body.append(canvas)
    if (!anchor || !positionCanvas(canvas, anchor) || !renderer) {
      canvas.hidden = true
      pause()
      report(!inSession ? 'not in a session' : !anchor ? 'no unique composer' : renderer ? 'no room' : 'canvas unavailable')
      return
    }
    const { activity, delay } = tracker.update(readSignals(anchor), now)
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
