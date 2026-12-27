/** A kind of step that has its own scene. */
export type Step = 'thinking' | 'command' | 'code' | 'read' | 'web' | 'team'
export type Activity = 'idle' | 'working' | 'replying' | 'done' | Step

export type Signals = {
  generating: boolean
  step?: Step
  streaming?: boolean
  succeeded?: boolean
  reset?: boolean
}

const settlingMs = 180
const celebrationMs = 900

export function createTracker() {
  let activity: Activity = 'idle'
  let deadline: number | null = null
  let awaitingStopRemoval = false
  let previousSuccess = false

  return {
    update(signals: Signals, nowMs: number): { activity: Activity; delay: number | null } {
      const confirmedSuccess = signals.succeeded === true && !previousSuccess
      previousSuccess = signals.succeeded === true
      if (!signals.generating) awaitingStopRemoval = false

      if (deadline !== null && nowMs >= deadline) {
        activity = 'idle'
        deadline = null
      }

      const active = activity !== 'idle' && activity !== 'done'
      if (signals.reset) {
        activity = 'idle'
        deadline = null
        awaitingStopRemoval = signals.generating
      } else if (active && confirmedSuccess) {
        activity = 'done'
        deadline = nowMs + celebrationMs
        awaitingStopRemoval = signals.generating
      } else if (signals.generating && !awaitingStopRemoval) {
        activity = signals.step ?? (signals.streaming || activity === 'replying' ? 'replying' : 'working')
        deadline = null
      } else if (active && deadline === null) {
        // A stop control can disappear briefly while the composer replaces it.
        deadline = nowMs + settlingMs
      }

      return { activity, delay: deadline === null ? null : deadline - nowMs }
    },
  }
}
