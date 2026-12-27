import type { Doing, OwnWork } from '../../types'
import { greet, press, step, typing } from '../../hooks/clicks'
import { begin, betweenOf, dropOf, FRAME_MS, FRAMES_PER_TICK, hear, idleOf, move, stillOf, tick, timeOf } from '../../hooks/motion'
import type { Live } from '../../hooks/motion'
import { COMPUTERS, frame, PER_COLUMN, PER_ROW } from '../../hooks/scenes'
import type { Part } from '../../hooks/scenes'
import { isResting } from './activity'
import type { Activity } from './activity'

/** The work he does himself. It stays on his screen while he thinks about what is next. */
const work: Partial<Record<Activity, OwnWork>> = {
  command: 'command',
  code: 'code',
  read: 'read',
  web: 'web',
  message: 'reply',
}
const typingAfter = Math.ceil(1000 / FRAME_MS)
const maxCatchUp = 12

type Options = {
  random?: () => number
  /** He only passes the time while there is someone to see it. */
  isWatched?: () => boolean
  /** Which of the ways to turn up he uses. Without one he is simply there. */
  arrives?: number
}

export function createScene({ random = Math.random, isWatched = () => true, arrives }: Options = {}) {
  let live: Live | undefined
  let activity: Activity | undefined
  let reduced: boolean | undefined
  let computer = Math.floor(random() * COMPUTERS)
  let task: OwnWork | null = null
  let isAtDesk = false
  let isTyping = false
  let previousFrame = 0
  let tickPhase = 0

  const act = (still: boolean): Doing['act'] => {
    switch (activity) {
      case undefined:
      case 'idle': return 'idle'
      case 'spent': return 'spent'
      case 'compact': return 'compact'
      // Without motion there are no hops, and nothing to say when he may leave his desk.
      case 'done': return still ? 'idle' : 'done'
      case 'stopped': return isAtDesk && !still ? 'pause' : 'idle'
      case 'team': return 'team'
      case 'working':
      case 'thinking': return isTyping ? 'reply' : isAtDesk ? 'think' : 'ponder'
      default: return work[activity] ?? 'command'
    }
  }
  const doing = (still = false): Doing => {
    // One agent stands in for however many there are. It is only seen on his screen.
    const helpers = activity === 'team' ? [1] : []
    return { act: act(still), task, computer, helpers, born: helpers.length }
  }
  const draw = (live: Live): readonly Part[] => {
    greet(live, false)
    return frame(live.scene, timeOf(live), live.computer, live.shown, { helpers: typing(live), room: 0 },
      dropOf(live), idleOf(live), live.lids.shut > 0, betweenOf(live))
  }

  return {
    frame(nextActivity: Activity, frameIndex: number, nextReduced: boolean): readonly Part[] {
      if (!live || activity !== nextActivity || reduced !== nextReduced) {
        // One computer for the whole response, and never the one he had last. But if he is still waiting at his desk
        // after being stopped, he stays there.
        if (isResting(activity) && !isResting(nextActivity) && live?.scene !== 'pause') {
          computer = (computer + 1 + Math.floor(random() * (COMPUTERS - 1))) % COMPUTERS
          isAtDesk = false
        }
        activity = nextActivity
        isTyping = false
        task = work[activity] ?? task
        if (work[activity] || activity === 'team') isAtDesk = true
        else if (activity === 'spent') isAtDesk = false
        if (!live || reduced !== nextReduced || nextReduced) {
          live = begin(doing(nextReduced), undefined, live || nextReduced ? undefined : arrives)
          tickPhase = 0
        } else {
          hear(live, doing())
        }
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
        if (activity === 'working' && index + 1 >= typingAfter && !isTyping) {
          isTyping = isAtDesk = true
          task = 'reply'
          hear(live, doing())
        }
        tickPhase = (tickPhase + 1) % FRAMES_PER_TICK
        if (tickPhase === 0) tick(live, isWatched())
        move(live, 0, false)
        step(live, false)
      }
      previousFrame = frameIndex
      return draw(live)
    },

    /** A click at a place in his picture. He only answers if it is on something that is painted, and motion is welcome. */
    press(x: number, y: number) {
      const target = live
      if (!target || reduced) return
      const at = { x: x / PER_COLUMN, y: y / PER_ROW }
      press(target, 0, { type: 'down', button: 'left', ...at, fine: at }, () => draw(target))
    },
  }
}
