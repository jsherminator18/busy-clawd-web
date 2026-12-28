import type { Doing, OwnWork, Spent } from '../../types'
import { greet, press, step, typing } from '../../hooks/clicks'
import { begin, betweenOf, dropOf, FRAME_MS, FRAMES_PER_TICK, hear, idleOf, isAway, move, PAUSE_FOR, stillOf, stillTimeOf, tick, timeOf } from '../../hooks/motion'
import type { Live } from '../../hooks/motion'
import { STILL_PAGE } from '../../hooks/nap'
import { MOST_HELPERS } from '../../hooks/pixels'
import { isTicked, pick } from '../../hooks/repertoire'
import { COMPUTER, COMPUTERS, frame, HELPER_WIDTH, JUMP, PER_COLUMN, PER_ROW } from '../../hooks/scenes'
import type { Part } from '../../hooks/scenes'
import { SPENT } from '../../hooks/spent'
import { maybeSilly } from '../../hooks/thoughts'
import { isResting, isSameCrew, nobody } from './activity'
import type { Activity } from './activity'
import type { Options as Picked } from './options'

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
  /** What they wear, how many minis there may be, and what is ticked of all he can do. */
  picked?: () => Pick<Picked, 'everyone' | 'most' | 'chosen'>
  /** When there is usage again, if the page says so. */
  resetsAt?: () => number | undefined
}

export function createScene({ random = Math.random, isWatched = () => true, arrives, picked, resetsAt }: Options = {}) {
  let live: Live | undefined
  let activity: Activity | undefined
  let reduced: boolean | undefined
  /** Another computer than the last one, of those that are ticked, if there is another. */
  const another = (last: number, from: number): number => {
    const chosen = picked?.().chosen ?? {}
    const others = Array.from({ length: COMPUTERS - from }, (_, i) => (last + from + i) % COMPUTERS)
      .filter(which => isTicked(COMPUTER, COMPUTER.turns[which], chosen))
    return others[Math.floor(random() * others.length)] ?? last
  }
  let computer = another(0, 0)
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
  let isStale = false
  /** What he does while there is no usage, and what he did the last time, so that they take turns. */
  let spent: Spent | undefined
  let lastSpent: string | undefined
  let wasCutOff = false
  /** What he did last, and which silly thing he is to do in this think, if any and if it lasts. */
  let last: Doing['act'] | undefined
  let silly: number | undefined

  /** Finds him something to do without usage, also when what he is at isn't ticked or possible any more. Answers whether that changed. */
  const rest = (): boolean => {
    const { chosen = {}, most = MOST_HELPERS } = picked?.() ?? {}
    // He takes two minis to the bar, which need the room beside him.
    const can = ({ id }: { id: string }) => id !== 'bar' || (most >= 2 && crew.agents === 0 && !crew.hasShell)
    const turn = SPENT.turns.find(({ id }) => id === spent?.how)
    const how = spent && turn && can(turn) && isTicked(SPENT, turn, chosen) ? spent.how : pick(SPENT, chosen, lastSpent, can, random)?.id ?? 'slump'
    const until = resetsAt?.()
    if (spent?.how === how && spent.until === until) return false
    lastSpent = how
    // Whether the hours are counted to twelve is up to the browser's language.
    spent = { isAtDesk: spent?.isAtDesk ?? isAtDesk, from: spent?.from ?? Date.now(), how, ...(until !== undefined && { until, isTwelve: true }) }
    return true
  }

  const act = (still: boolean): Doing['act'] => {
    switch (activity) {
      case undefined:
      case 'idle': return 'idle'
      case 'spent': return 'spent'
      case 'offline': return 'stuck'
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
    const now = act(still)
    if (now !== last) {
      last = now
      silly = now === 'think' || now === 'ponder' ? maybeSilly(now, undefined, picked?.().chosen, random) : undefined
    }
    return { act: now, task, computer, helpers, born,
      ...(silly !== undefined && { silly }), ...(spent && { spent }),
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
  const start = (still: boolean, arrives?: number): Live => {
    const { everyone, most, chosen } = picked?.() ?? {}
    return begin(doing(still), everyone, arrives, most, chosen, Date.now())
  }
  const draw = (live: Live): readonly Part[] => {
    greet(live, false)
    return frame(live.scene, timeOf(live), live.computer, live.shown, { helpers: typing(live), room, most: live.most },
      dropOf(live), idleOf(live), live.lids.shut > 0, betweenOf(live))
  }

  /** The last picture, to tell who is where in it. */
  let drawn: readonly Part[] = []
  const scene = {
    frame(given: Activity, frameIndex: number, nextReduced: boolean, nextCrew = nobody, nextRoom = 0): readonly Part[] {
      room = nextRoom
      const isNews = !isSameCrew(crew, nextCrew)
      crew = nextCrew
      // Once there is usage or a connection again he only gets up. The answer before that is long over.
      if (given === 'spent' || given === 'offline') wasCutOff = true
      else if (!isResting(given)) wasCutOff = false
      const nextActivity = wasCutOff && (given === 'done' || given === 'stopped') ? 'idle' : given
      if (nextActivity !== 'spent') spent = undefined
      const isOther = nextActivity === 'spent' && rest()
      if (!live || activity !== nextActivity || reduced !== nextReduced) {
        // One computer for the whole response, and never the one he had last. But if he is still waiting at his desk
        // after being stopped, or was trying to get through, he stays there.
        if (isResting(activity) && activity !== 'offline' && (!isResting(nextActivity) || nextActivity === 'offline') && live?.scene !== 'pause') {
          computer = another(computer, 1)
          isAtDesk = false
        }
        activity = nextActivity
        isTyping = false
        task = work[activity] ?? task
        if (work[activity] || activity === 'team' || activity === 'waiting' || activity === 'offline') isAtDesk = true
        else if (activity === 'spent') isAtDesk = false
        if (!live || reduced !== nextReduced || nextReduced) {
          live = start(nextReduced, live || nextReduced ? undefined : arrives)
          tickPhase = 0
        } else {
          tell(live)
        }
        reduced = nextReduced
        previousFrame = 0
      } else if (isNews || isOther || (isStale && reduced)) {
        if (reduced) live = start(true)
        else tell(live)
      }
      isStale = false
      live.now = Date.now()

      if (reduced) {
        const shown = live.shown && { act: live.shown.act, t: live.shown.act === 'zeds' ? STILL_PAGE : 18 }
        const helpers = live.helpers.map(helper => ({ ...helper, age: 60, isBlinking: false, ...(helper.leaving !== undefined && { leaving: JUMP }) }))
        return frame(live.scene, stillTimeOf(live), live.computer, shown, { helpers, room, most: live.most }, 0, undefined, false, stillOf(live))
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

    /** Something else was picked. On the move he goes down to change, and held still he simply has it on. */
    pick() {
      if (!live || !picked) return
      const { everyone, most, chosen } = picked()
      Object.assign(live, { wants: everyone, most, chosen })
      isStale = true
    },

    /** Who is painted at a place in his picture: him, a mini by its look from 1, or nobody. */
    whoIsAt(x: number, y: number): number | undefined {
      if (!live || !drawn.some(([left, top, w, h]) => x >= left && x < left + w && y >= top && y < top + h)) return undefined
      const place = room - 1 - Math.floor(x / HELPER_WIDTH)
      const mini = place < 0 || isAway(live) ? undefined : live.helpers.find(helper => helper.place === place)
      return mini ? mini.look + 1 : 0
    },

    /** A click at a place in his picture. He only answers if it is on something that is painted, and motion is welcome. */
    press(x: number, y: number) {
      const target = live
      if (!target || reduced) return
      const at = { x: x / PER_COLUMN, y: y / PER_ROW }
      press(target, room, { type: 'down', button: 'left', ...at, fine: at }, () => draw(target))
    },
  }
  return {
    ...scene,
    frame: (...now: Parameters<typeof scene.frame>): readonly Part[] => (drawn = scene.frame(...now)),
  }
}
