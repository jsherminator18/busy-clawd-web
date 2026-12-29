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

/** The top of what an element takes up in the layout, or Infinity if that is nothing. */
export function topOf(element: Element): number {
  const { display, position } = getComputedStyle(element)
  // Only what is in it has a place of its own.
  if (display === 'contents') return Math.min(...Array.from(element.children, topOf))
  // Text for screen readers, and buttons that float over the transcript.
  if (position === 'absolute' || position === 'fixed') return Infinity
  return visibleRect(element as HTMLElement)?.top ?? Infinity
}

/** Answers how many minis there is room for on his left, or null if there isn't even room for him. He stands on `ground`. */
export function positionCanvas(canvas: HTMLCanvasElement, anchor: HTMLElement, ground: number): number | null {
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
  // His feet are at the bottom of the canvas, so he stands right on the ground.
  const top = Math.floor(ground) - height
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

/** Whether an element paints anything behind what is in it. The page also has layers that only hold others. */
const isPainted = (element: Element): boolean => {
  const { backgroundColor, backgroundImage } = getComputedStyle(element)
  return backgroundImage !== 'none' || !/^transparent$|^rgba\(.*, 0\)$|\/ 0\)$/.test(backgroundColor)
}

/** Whether something of the page, such as a menu or a dialog, is in front of him at this place in the window. */
export function isCovered(canvas: HTMLCanvasElement, anchor: Element, x: number, y: number): boolean {
  // Clicks go through him, so he is only found while they don't.
  canvas.style.pointerEvents = 'auto'
  const top = document.elementFromPoint(x, y)
  canvas.style.pointerEvents = 'none'
  if (top === canvas) return false
  for (let element = top; element && !element.contains(anchor); element = element.parentElement) {
    if (isPainted(element)) return true
  }
  return false
}
