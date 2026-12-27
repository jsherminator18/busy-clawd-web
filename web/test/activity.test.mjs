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
const streaming = { generating: true, streaming: true }
const succeeded = { generating: false, succeeded: true }

test('tracks a verified streaming turn and celebrates completion once', () => {
  replay([
    [0, succeeded, 'idle'],
    [10, generating, 'working'],
    [20, streaming, 'replying'],
    [30, generating, 'replying'],
    [40, ready, 'replying', 180],
    [100, succeeded, 'done', 900],
    [500, succeeded, 'done', 500],
    [1000, succeeded, 'idle'],
    [1010, { generating: true, succeeded: true }, 'working'],
    [1020, succeeded, 'working', 180],
    [1200, succeeded, 'idle'],
  ])
})

test('settles a replaced stop control and returns to idle after consecutive turns', () => {
  replay([
    [0, ready, 'idle'],
    [10, generating, 'working'],
    [20, ready, 'working', 180],
    [100, generating, 'working'],
    [110, ready, 'working', 180],
    [289, ready, 'working', 1],
    [290, ready, 'idle'],
    [300, generating, 'working'],
    [310, ready, 'working', 180],
    [490, ready, 'idle'],
    [500, succeeded, 'idle'],
  ])
})

test('resets immediately and suppresses the outgoing control until it is removed', () => {
  replay([
    [0, generating, 'working'],
    [10, streaming, 'replying'],
    [20, { generating: true, reset: true, succeeded: true }, 'idle'],
    [30, generating, 'idle'],
    [40, ready, 'idle'],
    [50, succeeded, 'idle'],
    [60, generating, 'working'],
  ])
})

test('a reset during settling clears the pending turn', () => {
  replay([
    [0, generating, 'working'],
    [10, ready, 'working', 180],
    [20, { generating: false, reset: true }, 'idle'],
    [30, succeeded, 'idle'],
  ])
})

test('a regenerated response interrupts the previous celebration', () => {
  replay([
    [0, generating, 'working'],
    [10, { generating: true, succeeded: true }, 'done', 900],
    [20, generating, 'done', 890],
    [30, ready, 'done', 880],
    [40, generating, 'working'],
    [50, succeeded, 'done', 900],
    [950, ready, 'idle'],
  ])
})

test('navigation, a missing composer and ambiguous controls reset a turn quietly', () => {
  replay([
    [0, { generating: false, streaming: true }, 'idle'],
    [10, streaming, 'replying'],
    [20, { ...succeeded, reset: true }, 'idle'],
    [30, succeeded, 'idle'],
    [40, generating, 'working'],
    [50, ready, 'working', 180],
    [60, { generating: false, reset: true }, 'idle'],
    [70, generating, 'working'],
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
    [60, { generating: true, step: 'read' }, 'read'],
    [70, ready, 'read', 180],
    [250, ready, 'idle'],
  ])
})
