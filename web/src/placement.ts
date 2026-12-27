import { WIDTH as width, HEIGHT as height } from '../../hooks/pixels.ts'
const gap = 8

function visibleRect(element: HTMLElement): DOMRect | null {
  if (!element.isConnected || element.checkVisibility?.({
    opacityProperty: true,
    visibilityProperty: true,
  }) === false) {
    return null
  }

  const rect = element.getBoundingClientRect()
  const { clientWidth, clientHeight } = element.ownerDocument.documentElement
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0 &&
    rect.left < clientWidth && rect.top < clientHeight ? rect : null
}

const composerRoot = '[data-cds="ChatComposer"], [data-perf-region="composer"]'
const knownInput = '[data-testid="code-prompt-input"], [data-testid="chat-input"], [data-message-box]'
const editorSelector = 'textarea, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]'
const sendControl = 'button:is([aria-label="Send" i], [aria-label="Send message" i], [aria-label="Stop response" i], [data-testid="stop-button"], [data-testid="code-prompt-send"])'

export function findComposer(): HTMLElement | null {
  // A second editor (for example, a document pane) must not displace the chat input.
  const candidates = new Set<HTMLElement>()
  let best = 0
  for (const editor of document.querySelectorAll<HTMLElement>(editorSelector)) {
    if (editor.closest('[hidden], [inert], [aria-hidden="true"], [role="search"]')) continue
    const root = editor.closest<HTMLElement>(composerRoot)
    const legacy = editor.closest<HTMLElement>('[data-testid="chat-input"]')
    const known = editor.matches(knownInput) || !!legacy
    const fieldset = editor.closest<HTMLElement>('fieldset')
    const wrapper = fieldset ?? editor.closest<HTMLElement>('form, [role="form"]')
    const anchor = root ?? fieldset ?? (legacy !== editor ? legacy : null) ?? wrapper ?? editor
    let rank = 0
    if (root && known) rank = 4
    else if (root || known) rank = 3
    else if (wrapper?.querySelector(sendControl)) rank = 2
    else if (fieldset && editor.matches('.ProseMirror') && !editor.closest('dialog, [role="dialog"]')) rank = 1
    if (!rank || rank < best || !visibleRect(editor) || !visibleRect(anchor)) continue
    if (rank > best) candidates.clear()
    best = rank
    candidates.add(anchor)
  }
  return candidates.size === 1 ? [...candidates][0] : null
}

export function positionCanvas(canvas: HTMLCanvasElement, anchor: HTMLElement): boolean {
  const rect = visibleRect(anchor)
  const { clientWidth } = anchor.ownerDocument.documentElement
  const left = rect ? Math.floor(Math.min(rect.right, clientWidth)) - width : -1
  const top = rect ? Math.floor(rect.top) - height - gap : -1
  const fits = rect !== null && top >= 0 && left >= Math.max(0, rect.left)

  const hidden = !fits
  if (canvas.hidden !== hidden) canvas.hidden = hidden
  if (fits) {
    Object.assign(canvas.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '1000',
      width: `${width}px`,
      height: `${height}px`,
      left: `${left}px`,
      top: `${top}px`,
    })
  }
  return fits
}
