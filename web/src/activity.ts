export type Activity = 'idle' | 'working' | 'replying' | 'done'

export type Signals = {
  generating: boolean
  streaming?: boolean
  succeeded?: boolean
  cancelled?: boolean
  failed?: boolean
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

      const active = activity === 'working' || activity === 'replying'
      if (signals.reset || signals.cancelled || signals.failed) {
        activity = 'idle'
        deadline = null
        awaitingStopRemoval = signals.generating
      } else if (active && confirmedSuccess) {
        activity = 'done'
        deadline = nowMs + celebrationMs
        awaitingStopRemoval = signals.generating
      } else if (signals.generating && !awaitingStopRemoval) {
        activity = signals.streaming || activity === 'replying' ? 'replying' : 'working'
        deadline = null
      } else if (active && deadline === null) {
        // A stop control can disappear briefly while the composer replaces it.
        deadline = nowMs + settlingMs
      }

      return { activity, delay: deadline === null ? null : deadline - nowMs }
    },
  }
}
