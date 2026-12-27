import assert from 'node:assert/strict'
import test from 'node:test'
import { createTracker } from '../src/activity.ts'

function replay(steps) {
  const tracker = createTracker()
  for (const [time, signals, activity, delay = null] of steps) {
    assert.deepEqual(tracker.update(signals, time), { activity, delay }, `at ${time} ms`)
  }
}

const ready = { generating: false }
const generating = { generating: true }
const reset = { generating: false, reset: true }

test('a response is done once the stop control has been gone for a moment, and only once', () => {
  replay([
    [0, ready, 'idle'],
    [10, generating, 'working'],
    [20, ready, 'working', 180],
    [100, generating, 'working'],
    [110, ready, 'working', 180],
    [289, ready, 'working', 1],
    [290, ready, 'done'],
    [5000, ready, 'done'],
    [5010, generating, 'working'],
    [5020, ready, 'working', 180],
    [5200, ready, 'done'],
  ])
})

test('tells a stopped response from a finished one', () => {
  replay([
    [0, generating, 'working'],
    [10, { generating: true, stopped: true }, 'working'],
    [20, { generating: false, stopped: true }, 'working', 180],
    [200, { generating: false, stopped: true }, 'stopped'],
    [9000, ready, 'stopped'],
    [9010, generating, 'working'],
  ])
})

test('ambiguous controls reset a turn quietly', () => {
  replay([
    [0, generating, 'working'],
    [10, ready, 'working', 180],
    [20, reset, 'idle'],
    [30, ready, 'idle'],
    [40, generating, 'working'],
    [50, reset, 'idle'],
    [300, ready, 'idle'],
  ])
})

test('follows each step and goes back to thinking in between', () => {
  replay([
    [0, generating, 'working'],
    [10, { generating: true, step: 'command' }, 'command'],
    [20, { generating: true, step: 'code' }, 'code'],
    [30, ready, 'code', 180],
    [40, { generating: true, step: 'code' }, 'code'],
    [50, generating, 'working'],
    [60, { generating: true, step: 'thinking' }, 'thinking'],
    [70, ready, 'thinking', 180],
    [250, ready, 'done'],
  ])
})
