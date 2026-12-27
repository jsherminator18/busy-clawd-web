import { readStates, stepFor } from './claude'

// Only the diagnostic build includes this file.
const storageKey = 'busy-clawd-phrases'
const maxEntries = 400

function load(): string[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(saved) ? saved.filter(entry => typeof entry === 'string') : []
  } catch {
    return []
  }
}

/** A status badge, and a list of the step labels and page states seen in this tab. Nothing leaves the browser. */
export function createDebug() {
  const seen = new Set(load())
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
    toggle.textContent = `Phrases: ${seen.size}`
    // Labels without a scene come first. They are the ones to add.
    const lines = [...seen].map(entry => {
      const [kind, state, label] = JSON.parse(entry) as string[]
      return kind === 'step' ? `${stepFor(label) ?? '?'} | ${state} | ${label}` : `${kind} | ${state}`
    })
    list.value = lines.sort((a, b) => Number(b.startsWith('?')) - Number(a.startsWith('?')) || a.localeCompare(b)).join('\n')
  }
  const save = () => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify([...seen]))
    } catch { /* The list still works until the page is reloaded. */ }
    show()
  }
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden
    if (!panel.hidden) list.select()
  })
  clear.addEventListener('click', () => {
    seen.clear()
    save()
  })
  // Keys pressed in the list are not for the page: Escape would stop Claude.
  root.addEventListener('keydown', event => event.stopPropagation())
  show()

  return {
    root,
    report(state: string) {
      const label = 'Busy Clawd · ' + state
      if (status.textContent !== label) status.textContent = label
      if (!root.isConnected) document.body.append(root)
    },
    collect() {
      const before = seen.size
      for (const entry of readStates()) if (seen.size < maxEntries) seen.add(JSON.stringify(entry))
      if (seen.size !== before) save()
    },
  }
}
