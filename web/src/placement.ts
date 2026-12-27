import { WIDTH as width, HEIGHT as height } from '../../hooks/pixels.ts'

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

export function positionCanvas(canvas: HTMLCanvasElement, anchor: HTMLElement): boolean {
  const rect = visibleRect(anchor)
  if (!rect) {
    canvas.hidden = true
    return false
  }
  const { clientWidth } = anchor.ownerDocument.documentElement
  const left = Math.floor(Math.min(rect.right, clientWidth)) - width
  // His feet are at the bottom of the canvas, so he stands right on the composer.
  const top = Math.floor(rect.top) - height
  const fits = top >= 0 && left >= Math.max(0, rect.left)

  canvas.hidden = !fits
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
