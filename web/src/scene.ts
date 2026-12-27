import type { Doing, OwnWork } from '../../types'
import { greet, press, step, typing } from '../../hooks/clicks'
import { begin, betweenOf, dropOf, FRAME_MS, FRAMES_PER_TICK, hear, idleOf, move, PAUSE_FOR, stillOf, tick, timeOf } from '../../hooks/motion'
import type { Live } from '../../hooks/motion'
import { COMPUTERS, frame, JUMP, PER_COLUMN, PER_ROW } from '../../hooks/scenes'
import type { Part } from '../../hooks/scenes'
import { isResting, isSameCrew, nobody } from './activity'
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
  let crew = nobody
  let room = 0
  let helpers: number[] = []
  let born = 0
  let hadShell = false

  const act = (still: boolean): Doing['act'] => {
    switch (activity) {
      case undefined:
      case 'idle': return 'idle'
      case 'spent': return 'spent'
      case 'compact': return 'compact'
      case 'waiting': return 'pause'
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
    // The page only says how many there are. Whoever started first is taken to be done first.
    const count = Math.max(crew.agents, activity === 'team' ? 1 : 0)
    helpers = helpers.slice(Math.max(0, helpers.length - count))
    while (helpers.length < count) helpers.push(born++)
    hadShell ||= crew.hasShell
    return { act: act(still), task, computer, helpers, born,
      ...(hadShell && { shell: crew.hasShell ? 'running' as const : crew.shellEnd ?? 'completed' as const }) }
  }
  /** Tells him what is new. The page can say how a command ended only after he took it to have simply finished. */
  const tell = (live: Live) => {
    const now = doing()
    hear(live, now)
    if (!live.ended || !now.shell) return
    if (now.shell === 'stopped') delete live.ended
    else live.ended.how = now.shell
  }
  const draw = (live: Live): readonly Part[] => {
    greet(live, false)
    return frame(live.scene, timeOf(live), live.computer, live.shown, { helpers: typing(live), room },
      dropOf(live), idleOf(live), live.lids.shut > 0, betweenOf(live))
  }

  return {
    frame(nextActivity: Activity, frameIndex: number, nextReduced: boolean, nextCrew = nobody, nextRoom = 0): readonly Part[] {
      room = nextRoom
      const isNews = !isSameCrew(crew, nextCrew)
      crew = nextCrew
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
        if (work[activity] || activity === 'team' || activity === 'waiting') isAtDesk = true
        else if (activity === 'spent') isAtDesk = false
        if (!live || reduced !== nextReduced || nextReduced) {
          live = begin(doing(nextReduced), undefined, live || nextReduced ? undefined : arrives)
          tickPhase = 0
        } else {
          tell(live)
        }
        reduced = nextReduced
        previousFrame = 0
      } else if (isNews) {
        if (reduced) live = begin(doing(true))
        else tell(live)
      }

      if (reduced) {
        const shown = live.shown && { act: live.shown.act, t: 18 }
        const helpers = live.helpers.map(helper => ({ ...helper, age: 60, isBlinking: false, ...(helper.leaving !== undefined && { leaving: JUMP }) }))
        return frame(live.scene, 18, live.computer, shown, { helpers, room }, 0, undefined, false, stillOf(live))
      }

      // Keep a long stall from running an unbounded batch of animation steps.
      for (let index = Math.max(previousFrame, frameIndex - maxCatchUp); index < frameIndex; index++) {
        // Typing is visual feedback for a long active turn. It carries no information about response streaming.
        if (activity === 'working' && index + 1 >= typingAfter && !isTyping) {
          isTyping = isAtDesk = true
          task = 'reply'
          tell(live)
        }
        // He would get up after a while, but an answer can take longer.
        if (activity === 'waiting' && live.scene === 'pause') live.since = Math.min(live.since, PAUSE_FOR - 2)
        tickPhase = (tickPhase + 1) % FRAMES_PER_TICK
        if (tickPhase === 0) tick(live, isWatched(), room)
        move(live, room, false)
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
      press(target, room, { type: 'down', button: 'left', ...at, fine: at }, () => draw(target))
    },
  }
}
