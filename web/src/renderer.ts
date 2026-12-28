import { HELPER_WIDTH, WIDTH, HEIGHT as height, type Part } from '../../hooks/pixels.ts'
import { isSameCrew, nobody } from './activity.ts'
import type { Activity, Crew } from './activity'

export function createRenderer(
  canvas: HTMLCanvasElement,
  frameDuration: number,
  scene: (activity: Activity, frame: number, reduced: boolean, crew: Crew, room: number) => readonly Part[],
) {
  const context = canvas.getContext('2d')
  const view = canvas.ownerDocument.defaultView
  if (!context || !view) return null

  let activity: Activity = 'idle'
  let reduced = false
  let crew = nobody
  let room = 0
  let elapsed = 0
  let lastTimestamp = 0
  let pending: number | null = null
  let drawnFrame = -1
  let drawnParts: readonly Part[] | null = null

  const draw = () => {
    const dpr = view.devicePixelRatio || 1
    const width = WIDTH + room * HELPER_WIDTH
    const backingWidth = Math.max(1, Math.round(width * dpr))
    const backingHeight = Math.max(1, Math.round(height * dpr))
    const resized = canvas.width !== backingWidth || canvas.height !== backingHeight
    const frame = Math.floor(elapsed / frameDuration)
    const previous = drawnParts
    const sameFrame = previous !== null && frame === drawnFrame
    if (!resized && sameFrame) return

    const parts = sameFrame ? previous : scene(activity, frame, reduced, crew, room)
    const sameParts = !resized && previous !== null && parts.length === previous.length &&
      parts.every((part, i) => part.every((value, j) => value === previous[i][j]))
    drawnFrame = frame
    if (sameParts) return
    drawnParts = parts

    if (resized) {
      canvas.width = backingWidth
      canvas.height = backingHeight
    }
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

  const show = (nextActivity: Activity, nextReduced: boolean, nextCrew = nobody, nextRoom = 0) => {
    if (!isSameCrew(crew, nextCrew) || room !== nextRoom) {
      crew = nextCrew
      room = nextRoom
      drawnFrame = -1
    }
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

  /** Has him drawn again although he is doing the same, for when something else was picked. */
  const refresh = () => { drawnFrame = -1 }

  return { show, pause, refresh }
}
