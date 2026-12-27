/** A kind of step that has its own scene. */
export type Step = 'thinking' | 'command' | 'code' | 'read' | 'web' | 'team' | 'message' | 'compact'
/** How a response ended. `stopped` is any end that isn't an answer. */
export type Ending = 'done' | 'stopped'
/** He is `spent` while there is no usage left. Like the endings and `idle`, that lasts until the next response starts. */
export type Activity = 'idle' | 'spent' | 'working' | Ending | Step

/** What goes on beside Claude's own work: how many agents are at it, and whether a command runs in the background. */
export type Crew = { agents: number; hasShell: boolean }
export const nobody: Crew = { agents: 0, hasShell: false }

export type Signals = {
  generating: boolean
  step?: Step
  /** How the last response ended, once that is known. */
  ending?: Ending
  spent?: boolean
  /** Agents still at work keep him at his desk after the response. */
  agents?: number
  reset?: boolean
}

const settlingMs = 180
// How long the crew stays when the page doesn't mention it. Other words can take its place for a while.
const crewStaysMs = 5000

export const isResting = (activity: Activity | undefined): boolean =>
  activity === undefined || activity === 'idle' || activity === 'spent' || activity === 'done' || activity === 'stopped'

export function createTracker() {
  let activity: Activity = 'idle'
  let deadline: number | null = null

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
          activity = signals.ending ?? 'done'
          deadline = null
        }
      } else if (activity !== 'idle' && signals.ending) {
        // The page can say so a little later than the stop control goes.
        activity = signals.ending
      }

      const shown = !isResting(activity) ? activity : signals.agents ? 'team' : signals.spent ? 'spent' : activity
      return { activity: shown, delay: deadline === null ? null : deadline - nowMs }
    },
  }
}

export function createCrew() {
  let crew = nobody
  let seenAt = 0

  return {
    update(seen: Crew | undefined, nowMs: number): { crew: Crew; delay: number | null } {
      const left = seenAt + crewStaysMs - nowMs
      if (seen) {
        crew = seen
        seenAt = nowMs
      } else if (left <= 0) crew = nobody
      const isThere = crew.agents > 0 || crew.hasShell
      return { crew, delay: !isThere ? null : seen ? crewStaysMs : left }
    },
  }
}
