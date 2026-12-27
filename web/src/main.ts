import { FRAME_MS } from '../../hooks/motion'
import { createTracker } from './activity'
import { readSignals } from './claude'
import { findComposer, positionCanvas } from './placement'
import { createRenderer } from './renderer'
import { createScene } from './scene'

declare const DIAGNOSTICS: boolean

if (location.origin === 'https://claude.ai' && window.top === window &&
    !document.querySelector('canvas[data-busy-clawd]')) {
  mount()
}

function makeBadge() {
  const badge = document.createElement('div')
  badge.dataset.busyClawdStatus = ''
  Object.assign(badge.style, {
    position: 'fixed', bottom: '12px', right: '12px', zIndex: '2147483647',
    background: '#20242c', color: '#fff', border: '1px solid #ef996d',
    padding: '6px 10px', borderRadius: '8px', font: '13px/18px system-ui',
    pointerEvents: 'none',
  })
  return badge
}

function mount() {
  const badge = DIAGNOSTICS ? makeBadge() : null
  function report(state: string) {
    if (!badge) return
    const label = 'Busy Clawd · ' + state
    if (badge.textContent !== label) badge.textContent = label
    if (!badge.isConnected) document.body.append(badge)
  }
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
    if (records.some(record => record.target !== canvas && record.target !== badge)) schedule()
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
    const current = findComposer()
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
      if (!canvas.hidden) canvas.hidden = true
      pause()
      report(!anchor ? 'no unique composer' : renderer ? 'no room' : 'canvas unavailable')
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
    childList: true, subtree: true,
    attributeFilter: ['aria-label', 'aria-hidden', 'data-testid', 'contenteditable', 'class',
      'data-cds', 'data-perf-region', 'data-message-box', 'role', 'style', 'disabled', 'aria-disabled', 'hidden', 'inert'],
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
    badge?.remove()
    canvas.remove()
  }, { signal })
  schedule()
}
