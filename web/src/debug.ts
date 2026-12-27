import { capture, topicNames } from './capture'
import { isSession, readCommandNames, readStates, stepFor } from './claude'

// Only the diagnostic build includes this file.
declare const BUILT: string

const storageKey = 'busy-clawd-phrases'
const partsKey = 'busy-clawd-failed-parts'
const captureEvery = 500
const maxEntries = 400

function load(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    return Array.isArray(saved) ? saved.filter(entry => typeof entry === 'string') : []
  } catch {
    return []
  }
}

/**
 * A status badge, and a list of the step labels, page states and masked page parts seen in this tab. Nothing leaves the
 * browser.
 */
export function createDebug() {
  const seen = new Set(load(storageKey))
  // The button that gives a command away can go before the step ends.
  const commands = new Set<string>()
  const parts = new Map<string, string[]>()
  for (const entry of load(partsKey)) {
    const [topic, part] = JSON.parse(entry) as [string, string]
    // An earlier version may have looked for something else.
    if (topicNames.includes(topic)) parts.set(topic, [...parts.get(topic) ?? [], part])
  }
  let captureTimer = 0
  const root = document.createElement('div')
  root.dataset.busyClawdStatus = ''
  Object.assign(root.style, {
    position: 'fixed', bottom: '12px', right: '12px', zIndex: '2147483647',
    background: '#20242c', color: '#fff', border: '1px solid #ef996d',
    padding: '6px 10px', borderRadius: '8px', font: '13px/18px system-ui',
    pointerEvents: 'none',
  })
  const status = document.createElement('span')
  const toggle = document.createElement('button')
  const panel = document.createElement('div')
  const list = document.createElement('textarea')
  const clear = document.createElement('button')
  for (const button of [toggle, clear]) {
    button.type = 'button'
    Object.assign(button.style, {
      pointerEvents: 'auto', cursor: 'pointer', marginLeft: '8px', padding: '0 6px',
      background: '#ef996d', color: '#20242c', border: '0', borderRadius: '4px', font: 'inherit',
    })
  }
  clear.textContent = 'Clear'
  panel.hidden = true
  list.readOnly = true
  list.setAttribute('aria-label', 'Collected phrases')
  Object.assign(list.style, {
    display: 'block', width: '420px', maxWidth: '80vw', height: '260px', marginBottom: '6px',
    pointerEvents: 'auto', background: '#14171c', color: '#fff', font: '12px/16px monospace',
  })
  panel.append(list, clear)
  root.append(panel, status, toggle)

  const show = () => {
    toggle.textContent = `Phrases: ${seen.size} · Page parts: ${parts.size}/${topicNames.length}`
    // Labels without a scene come first. They are the ones to add.
    const lines = [...seen].map(entry => {
      const [kind, state, label] = JSON.parse(entry) as string[]
      return kind === 'step' ? `${stepFor(label) ?? '?'} | ${state} | ${label}` : `${kind} | ${state}`
    })
    lines.sort((a, b) => Number(b.startsWith('?')) - Number(a.startsWith('?')) || a.localeCompare(b))
    const missing = topicNames.filter(topic => !parts.has(topic))
    lines.push('', `Script built: ${BUILT}`, `Browser says it is ${navigator.onLine ? 'online' : 'offline'}`, `Page parts not seen yet: ${missing.join(', ') || 'none'}`)
    for (const [topic, found] of parts) lines.push('', `== ${topic} ==`, ...found)
    list.value = lines.join('\n')
  }
  const save = () => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify([...seen]))
      const entries = [...parts].flatMap(([topic, found]) => found.map(part => JSON.stringify([topic, part])))
      sessionStorage.setItem(partsKey, JSON.stringify(entries))
    } catch { /* The list still works until the page is reloaded. */ }
    show()
  }
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden
    if (!panel.hidden) list.select()
  })
  clear.addEventListener('click', () => {
    seen.clear()
    parts.clear()
    save()
  })
  // Keys pressed in the list are not for the page: Escape would stop Claude.
  root.addEventListener('keydown', event => event.stopPropagation())
  show()
  const note = (kind: string, text: string) => {
    const entry = JSON.stringify([kind, text])
    if (seen.has(entry)) return
    seen.add(entry)
    save()
  }
  for (const event of ['offline', 'online']) window.addEventListener(event, () => note('browser', `said ${event}`))

  return {
    root,
    note,
    report(state: string) {
      const label = 'Busy Clawd · ' + state
      if (status.textContent !== label) status.textContent = label
      if (!root.isConnected) document.body.append(root)
    },
    collect() {
      let isChanged = false
      for (const name of readCommandNames()) {
        const entry = JSON.stringify(['step', 'busy', name])
        commands.add(entry)
        isChanged = seen.delete(entry) || isChanged
      }
      const before = seen.size
      for (const state of readStates()) {
        const entry = JSON.stringify(state)
        if (seen.size < maxEntries && !commands.has(entry)) seen.add(entry)
      }
      if (isChanged || seen.size !== before) save()
      // Going over the whole page takes longer, so it is done less often.
      captureTimer ||= window.setTimeout(() => {
        captureTimer = 0
        if (!isSession()) return
        const count = () => [...parts.values()].flat().length
        const known = count()
        capture(parts)
        if (count() !== known) save()
      }, captureEvery)
    },
  }
}
