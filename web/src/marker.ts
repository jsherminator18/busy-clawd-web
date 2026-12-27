import type { Activity } from './activity'
type PixelRect = readonly [x: number, y: number, width: number, height: number]

const symbols: Record<Activity, readonly PixelRect[]> = {
  idle: [[-4, -1, 8, 2]],
  working: [[-6, 0, 2, 3], [-1, -3, 2, 6], [4, -6, 2, 9]],
  replying: [[-6, -4, 12, 1], [-6, -3, 1, 6], [5, -3, 1, 6], [-6, 3, 12, 1], [-4, 4, 2, 2]],
  done: [[-5, 0, 2, 2], [-3, 2, 2, 2], [-1, 0, 2, 2], [1, -2, 2, 2], [3, -4, 2, 2]],
}

export function drawMarker(canvas: HTMLCanvasElement, activity: Activity): void {
  const context = canvas.getContext('2d')
  if (!context) return

  const width = 96
  const height = 48
  const dpr = canvas.ownerDocument.defaultView?.devicePixelRatio || 1
  const backingWidth = Math.max(1, Math.round(width * dpr))
  const backingHeight = Math.max(1, Math.round(height * dpr))
  if (canvas.width !== backingWidth) canvas.width = backingWidth
  if (canvas.height !== backingHeight) canvas.height = backingHeight
  context.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0)
  context.clearRect(0, 0, width, height)

  const markerWidth = 28
  const markerHeight = 18
  const x = width - markerWidth
  const y = height - markerHeight
  context.fillStyle = '#767e8b'
  context.fillRect(x, y, markerWidth, markerHeight)
  context.fillStyle = '#252930'
  context.fillRect(x + 1, y + 1, markerWidth - 2, markerHeight - 2)

  context.fillStyle = '#edf0f3'
  for (const [dx, dy, rectWidth, rectHeight] of symbols[activity]) {
    context.fillRect(x + markerWidth / 2 + dx, y + markerHeight / 2 + dy, rectWidth, rectHeight)
  }
}
