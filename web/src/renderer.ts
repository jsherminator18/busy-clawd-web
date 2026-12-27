import { WIDTH as width, HEIGHT as height, type Part } from '../../hooks/pixels.ts'
import type { Activity } from './activity'

export function createRenderer(
  canvas: HTMLCanvasElement,
  frameDuration: number,
  scene: (activity: Activity, frame: number, reduced: boolean) => readonly Part[],
) {
  const context = canvas.getContext('2d')
  const view = canvas.ownerDocument.defaultView
  if (!context || !view) return null

  let activity: Activity = 'idle'
  let reduced = false
  let elapsed = 0
  let lastTimestamp = 0
  let pending: number | null = null
  let drawnActivity: Activity | undefined
  let drawnFrame = -1
  let drawnParts: readonly Part[] = []

  const draw = () => {
    const dpr = view.devicePixelRatio || 1
    const backingWidth = Math.max(1, Math.round(width * dpr))
    const backingHeight = Math.max(1, Math.round(height * dpr))
    const resized = canvas.width !== backingWidth || canvas.height !== backingHeight
    const frame = Math.floor(elapsed / frameDuration)
    const sameFrame = activity === drawnActivity && frame === drawnFrame
    if (!resized && sameFrame) return

    const parts = sameFrame ? drawnParts : scene(activity, frame, reduced)
    const sameParts = !resized && drawnActivity !== undefined && parts.length === drawnParts.length &&
      parts.every((part, i) => part.every((value, j) => value === drawnParts[i][j]))
    drawnActivity = activity
    drawnFrame = frame
    if (sameParts) return
    drawnParts = parts

    if (canvas.width !== backingWidth) canvas.width = backingWidth
    if (canvas.height !== backingHeight) canvas.height = backingHeight
    context.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0)
    context.clearRect(0, 0, width, height)
    for (const [x, y, partWidth, partHeight, color] of parts) {
      context.fillStyle = color
      context.fillRect(x, y, partWidth, partHeight)
    }
  }

  const tick = (timestamp: number) => {
    elapsed += Math.max(0, timestamp - lastTimestamp)
    lastTimestamp = Math.max(timestamp, lastTimestamp)
    draw()
    pending = view.requestAnimationFrame(tick)
  }

  const pause = () => {
    if (pending === null) return
    view.cancelAnimationFrame(pending)
    pending = null
  }

  const show = (nextActivity: Activity, nextReduced: boolean) => {
    if (activity !== nextActivity || reduced !== nextReduced) {
      pause()
      activity = nextActivity
      drawnFrame = -1
      reduced = nextReduced
      elapsed = 0
    }

    draw()
    if (!reduced && pending === null) {
      lastTimestamp = view.performance.now()
      pending = view.requestAnimationFrame(tick)
    }
  }

  return { show, pause }
}
