/** A kind of step that has its own scene. */
export type Step = 'thinking' | 'command' | 'code' | 'read' | 'web' | 'team' | 'message' | 'compact' | 'waiting'
/** How a response ended. `stopped` is any end that isn't an answer. */
export type Ending = 'done' | 'stopped'
/** He is `spent` while there is no usage left, and `offline` while the page says the connection is lost and he tries to get through. Both are over once the next response starts. After compacting he is `compacted` if that worked. */
export type Activity = 'idle' | 'spent' | 'offline' | 'working' | 'compacted' | Ending | Step

/** How a command that ran in the background ended, unless it simply finished. */
export type Cut = 'failed' | 'stopped'
/** The latest row the page has about such a command. */
export type Notice = { row: object; how?: Cut }
/** What goes on beside Claude's own work: how many agents are at it, and whether a command runs in the background. */
export type Crew = { agents: number; hasShell: boolean; shellEnd?: Cut }
export const nobody: Crew = { agents: 0, hasShell: false }
export const isSameCrew = (a: Crew, b: Crew): boolean =>
  a.agents === b.agents && a.hasShell === b.hasShell && a.shellEnd === b.shellEnd
/**
 * What the page says about them: how many there are of each, or only how many tasks there are together. `started` is how
 * many agents the steps that are still running have started, also those that are done by now.
 */
export type Sighting = { started: number } & ({ agents: number; commands: number } | { tasks: number })

export type Signals = {
  generating: boolean
  step?: Step
  /** How the last response ended, once that is known. */
  ending?: Ending
  spent?: boolean
  offline?: boolean
  /** Whether the page says that something went wrong. */
  hasError?: boolean
  /** Agents still at work keep him at his desk after the response. */
  agents?: number
  reset?: boolean
}

const settlingMs = 180
// How long the crew stays when the page doesn't mention it. Other words can take its place for a while.
const crewStaysMs = 5000

export const isResting = (activity: Activity | undefined): boolean =>
  activity === undefined || activity === 'idle' || activity === 'spent' || activity === 'done' || activity === 'stopped' || activity === 'compacted'

export function createTracker() {
  let activity: Activity = 'idle'
  let deadline: number | null = null
  /** Whether usage or the connection was gone since. How the response before that ended is long over then. */
  let wasCutOff = false

  return {
    update(signals: Signals, nowMs: number): { activity: Activity; delay: number | null } {
      if (signals.reset) {
        activity = 'idle'
        deadline = null
      } else if (signals.generating) {
        activity = signals.step ?? 'working'
        deadline = null
      } else if (!isResting(activity)) {
        // A stop control can disappear briefly while the composer replaces it.
        deadline ??= nowMs + settlingMs
        if (nowMs >= deadline) {
          // Nothing was answered, so there is nothing to celebrate.
          activity = activity === 'compact' && signals.ending !== 'stopped' ? 'compacted' : signals.ending ?? 'done'
          deadline = null
        }
      } else if (activity !== 'idle' && activity !== 'compacted' && signals.ending) {
        // The page can say so a little later than the stop control goes.
        activity = signals.ending
      }

      // That it didn't work can also show a little later.
      if (activity === 'compacted' && (signals.hasError || signals.ending === 'stopped')) activity = 'idle'

      const shown = !isResting(activity) ? activity : signals.offline ? 'offline' : signals.agents ? 'team' : signals.spent ? 'spent' : activity
      if (shown === 'spent' || shown === 'offline') wasCutOff = true
      else if (!isResting(shown)) wasCutOff = false
      return { activity: wasCutOff && isResting(shown) && shown !== 'spent' ? 'idle' : shown, delay: deadline === null ? null : deadline - nowMs }
    },
  }
}

export function createCrew() {
  const unknown = { agents: 0, commands: 0, started: 0 }
  // The last time the page told agents and commands apart.
  let known = unknown
  let crew = nobody
  let seenAt = 0
  let hadShell = false
  // The row that was the latest while a command still ran. It is about an earlier one.
  let earlier: object | undefined

  /** Nobody comes back: whoever wasn't there the last time can only be an agent if one has started since. */
  const among = (tasks: number, started: number): number => {
    const more = tasks - known.agents - known.commands
    return more > 0 ? known.agents + Math.min(more, Math.max(0, started - known.started)) : Math.min(known.agents, tasks)
  }

  return {
    /** While the end of the transcript `isAway`, or its last line is about something else, nothing can be seen to be over. */
    update(seen: Sighting | undefined, nowMs: number, notice?: Notice, isAway = false): { crew: Crew; delay: number | null } {
      if (!seen && isAway) {
        seenAt = nowMs
        return { crew, delay: null }
      }
      const left = seenAt + crewStaysMs - nowMs
      if (seen) {
        seenAt = nowMs
        if ('tasks' in seen) {
          const agents = among(seen.tasks, seen.started)
          crew = { agents, hasShell: seen.tasks > agents }
        } else {
          known = seen
          crew = { agents: seen.agents, hasShell: seen.commands > 0 }
        }
      } else if (left <= 0) {
        known = unknown
        crew = nobody
      }
      // With only one command, there is no need to wait once the page says that it is over.
      const isOver = !seen && known.commands === 1 && notice && notice.row !== earlier
      if (crew.hasShell && !isOver) {
        hadShell = true
        if (seen) earlier = notice?.row
      } else if (hadShell && notice && notice.row !== earlier) {
        crew = { agents: crew.agents, hasShell: false, ...(notice.how && { shellEnd: notice.how }) }
      }
      const isThere = crew.agents > 0 || crew.hasShell
      return { crew, delay: !isThere ? null : seen ? crewStaysMs : left }
    },
  }
}
