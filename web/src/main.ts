import { readActivity, type Activity } from './activity'
import { drawMarker } from './marker'
import { findComposer, positionCanvas } from './placement'

const marker = 'canvas[data-busy-clawd]'
if (location.origin === 'https://claude.ai' && window.top === window && !document.querySelector(marker)) {
  mount()
}

function mount() {
  const badge = document.createElement('div')
  badge.dataset.busyClawdStatus = ''
  Object.assign(badge.style, {
    position: 'fixed', bottom: '12px', right: '12px', zIndex: '2147483647',
    background: '#20242c', color: '#fff', border: '1px solid #ef996d',
    padding: '6px 10px', borderRadius: '8px', font: '13px/18px system-ui',
    pointerEvents: 'none',
  })
  function report(state: string) {
    const label = 'Busy Clawd · ' + state
    if (badge.textContent !== label) badge.textContent = label
    if (!badge.isConnected) document.body.append(badge)
  }
  report('started')
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  canvas.dataset.busyClawd = ''
  canvas.setAttribute('aria-hidden', 'true')
  canvas.hidden = true
  document.body.append(canvas)

  let anchor: HTMLElement | null = null
  let activity: Activity = 'idle'
  let scale = 0
  let frame = 0
  const resize = new ResizeObserver(schedule)
  const mutations = new MutationObserver(records => {
    if (records.some(record => record.target !== canvas && record.target !== badge)) schedule()
  })

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(update)
  }

  function update() {
    frame = 0
    const current = findComposer()
    if (anchor !== current) {
      resize.disconnect()
      anchor = current
      if (anchor) resize.observe(anchor)
      activity = 'idle'
      scale = 0
    }
    if (!anchor) {
      report('no unique composer')
      canvas.hidden = true
      return
    }
    if (!canvas.isConnected) document.body.append(canvas)
    if (!positionCanvas(canvas, anchor)) return report('no room')
    if (!context) return report('canvas unavailable')
    const next = readActivity(anchor)
    report(next)
    if (next !== activity || scale !== devicePixelRatio) {
      drawMarker(canvas, next)
      activity = next
      scale = devicePixelRatio
    }
  }

  mutations.observe(document.documentElement, {
    childList: true, subtree: true,
    attributeFilter: ['aria-label', 'aria-hidden', 'data-testid', 'contenteditable', 'class',
      'data-cds', 'data-perf-region', 'data-message-box', 'role', 'style', 'disabled', 'aria-disabled', 'hidden', 'inert'],
  })
  // CSS-only transitions can finish after the mutation that started them.
  document.addEventListener('transitionend', schedule, true)
  document.addEventListener('animationend', schedule, true)
  window.addEventListener('resize', schedule)
  window.addEventListener('scroll', schedule, true)
  document.addEventListener('visibilitychange', schedule)
  window.addEventListener('pagehide', event => {
    if (event.persisted) return
    mutations.disconnect()
    resize.disconnect()
    cancelAnimationFrame(frame)
    document.removeEventListener('transitionend', schedule, true)
    document.removeEventListener('animationend', schedule, true)
    window.removeEventListener('resize', schedule)
    window.removeEventListener('scroll', schedule, true)
    document.removeEventListener('visibilitychange', schedule)
    badge.remove()
    canvas.remove()
  })
  schedule()
}
