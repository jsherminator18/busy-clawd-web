import { HELPER_WIDTH, MOST_HELPERS, WIDTH, HEIGHT as height } from '../../hooks/pixels.ts'

export function visibleRect(element: HTMLElement): DOMRect | null {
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

/** Answers how many minis there is room for on his left, or null if there isn't even room for him. */
export function positionCanvas(canvas: HTMLCanvasElement, anchor: HTMLElement): number | null {
  const rect = visibleRect(anchor)
  if (!rect) {
    canvas.hidden = true
    return null
  }
  const { clientWidth } = anchor.ownerDocument.documentElement
  const right = Math.floor(Math.min(rect.right, clientWidth))
  const spare = right - WIDTH - Math.max(0, rect.left)
  const room = Math.max(0, Math.min(MOST_HELPERS, Math.floor(spare / HELPER_WIDTH)))
  const width = WIDTH + room * HELPER_WIDTH
  // His feet are at the bottom of the canvas, so he stands right on the composer.
  const top = Math.floor(rect.top) - height
  const fits = top >= 0 && spare >= 0

  canvas.hidden = !fits
  if (fits) {
    Object.assign(canvas.style, {
      position: 'fixed',
      pointerEvents: 'none',
      // The same layer as the page, which comes before him. Menus open after him or in a higher layer, so they cover him.
      zIndex: '0',
      width: `${width}px`,
      height: `${height}px`,
      left: `${right - width}px`,
      top: `${top}px`,
    })
  }
  return fits ? room : null
}
