/** A kind of step that has its own scene. */
export type Step = 'thinking' | 'command' | 'code' | 'read' | 'web' | 'team' | 'message'
/** `done` and `stopped` are how the last response ended. Like `idle`, they last until the next one starts. */
export type Activity = 'idle' | 'working' | 'done' | 'stopped' | Step

export type Signals = {
  generating: boolean
  step?: Step
  stopped?: boolean
  reset?: boolean
}

const settlingMs = 180

export const isResting = (activity: Activity | undefined): boolean =>
  activity === undefined || activity === 'idle' || activity === 'done' || activity === 'stopped'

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
          activity = signals.stopped ? 'stopped' : 'done'
          deadline = null
        }
      }

      return { activity, delay: deadline === null ? null : deadline - nowMs }
    },
  }
}
