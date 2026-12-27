/** A kind of step that has its own scene. */
export type Step = 'thinking' | 'command' | 'code' | 'read' | 'web' | 'team' | 'message' | 'compact'
/** How a response ended. `stopped` is any end that isn't an answer. */
export type Ending = 'done' | 'stopped'
/** He is `spent` while there is no usage left. Like the endings and `idle`, that lasts until the next response starts. */
export type Activity = 'idle' | 'spent' | 'working' | Ending | Step

export type Signals = {
  generating: boolean
  step?: Step
  /** How the last response ended, once that is known. */
  ending?: Ending
  spent?: boolean
  reset?: boolean
}

const settlingMs = 180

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

      const shown = signals.spent && isResting(activity) ? 'spent' : activity
      return { activity: shown, delay: deadline === null ? null : deadline - nowMs }
    },
  }
}
