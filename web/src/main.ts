import { readActivity, type Activity } from './activity'
import { drawMarker } from './marker'
import { findComposer, positionCanvas } from './placement'

const marker = 'canvas[data-busy-clawd]'
if (location.origin === 'https://claude.ai' && window.top === window && !document.querySelector(marker)) {
  mount()
}

function mount() {
  const canvas = document.createElement('canvas')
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
    if (records.some(record => record.target !== canvas)) schedule()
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
      canvas.hidden = true
      return
    }
    if (!canvas.isConnected) document.body.append(canvas)
    if (!positionCanvas(canvas, anchor)) return
    const next = readActivity(anchor)
    if (next !== activity || scale !== devicePixelRatio) {
      drawMarker(canvas, next)
      activity = next
      scale = devicePixelRatio
    }
  }

  mutations.observe(document.documentElement, {
    childList: true, subtree: true,
    attributeFilter: ['aria-label', 'aria-hidden', 'data-testid', 'contenteditable', 'class',
      'style', 'disabled', 'aria-disabled', 'hidden', 'inert'],
  })
  window.addEventListener('resize', schedule)
  window.addEventListener('scroll', schedule, true)
  document.addEventListener('visibilitychange', schedule)
  window.addEventListener('pagehide', event => {
    if (event.persisted) return
    mutations.disconnect()
    resize.disconnect()
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', schedule)
    window.removeEventListener('scroll', schedule, true)
    document.removeEventListener('visibilitychange', schedule)
    canvas.remove()
  })
  schedule()
}
