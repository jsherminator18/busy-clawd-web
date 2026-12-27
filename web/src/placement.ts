const width = 96
const height = 48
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

export function findComposer(): HTMLElement | null {
  let composer: HTMLElement | null = null
  for (const editor of document.querySelectorAll<HTMLElement>('.ProseMirror[contenteditable="true"]')) {
    const anchor = editor.closest<HTMLElement>('fieldset') ??
      editor.closest<HTMLElement>('[data-testid="chat-input"]')
    if (!anchor || !visibleRect(editor) || !visibleRect(anchor)) continue
    if (composer && composer !== anchor) return null
    composer = anchor
  }
  return composer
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
