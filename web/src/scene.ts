import type { Doing } from '../../types'
import { begin, betweenOf, dropOf, FRAME_MS, FRAMES_PER_TICK, hear, idleOf, move, stillOf, tick, timeOf } from '../../hooks/motion'
import type { Live } from '../../hooks/motion'
import { frame } from '../../hooks/scenes'
import type { Part } from '../../hooks/scenes'
import type { Activity } from './activity'

const acts: Record<Activity, Doing['act']> = {
  idle: 'idle',
  working: 'think',
  thinking: 'think',
  replying: 'reply',
  done: 'done',
  command: 'command',
  code: 'code',
  read: 'read',
  web: 'web',
  team: 'team',
}
const laptop = 4
const typingAfter = Math.ceil(1000 / FRAME_MS)
const maxCatchUp = 12

function doing(activity: Activity): Doing {
  // One agent stands in for however many there are. It is only seen on his screen.
  const helpers = activity === 'team' ? [1] : []
  return { act: acts[activity], task: null, computer: laptop, helpers, born: helpers.length }
}

function start(activity: Activity) {
  const live = begin(doing(activity === 'done' ? 'idle' : activity))
  if (activity === 'done') {
    // The browser supplies a confirmed completion. Start the jump without the desktop's wait at the desk.
    hear(live, doing('done'))
    tick(live)
  }
  return live
}

export function createScene(): (activity: Activity, frameIndex: number, reduced: boolean) => readonly Part[] {
  let live: Live | undefined
  let activity: Activity | undefined
  let reduced: boolean | undefined
  let previousFrame = 0
  let tickPhase = 0

  return (nextActivity, frameIndex, nextReduced) => {
    if (!live || activity !== nextActivity || reduced !== nextReduced) {
      if (!live || reduced !== nextReduced || nextReduced || nextActivity === 'done') {
        live = start(nextActivity)
        tickPhase = 0
      } else {
        hear(live, doing(nextActivity))
      }
      activity = nextActivity
      reduced = nextReduced
      previousFrame = 0
    }

    if (reduced) {
      const shown = live.shown && { act: live.shown.act, t: 18 }
      return frame(live.scene, 18, live.computer, shown, { helpers: live.helpers, room: 0 }, 0, undefined, false, stillOf(live))
    }

    // Keep a long stall from running an unbounded batch of animation steps.
    for (let index = Math.max(previousFrame, frameIndex - maxCatchUp); index < frameIndex; index++) {
      // Typing is visual feedback for a long active turn. It carries no information about response streaming.
      if (activity === 'working' && index + 1 >= typingAfter && live.doing.act === 'think') {
        hear(live, doing('replying'))
      }
      tickPhase = (tickPhase + 1) % FRAMES_PER_TICK
      if (tickPhase === 0) tick(live)
      move(live, 0, false)
    }
    previousFrame = frameIndex

    return frame(live.scene, timeOf(live), live.computer, live.shown, { helpers: live.helpers, room: 0 }, dropOf(live), idleOf(live), live.lids.shut > 0, betweenOf(live))
  }
}
