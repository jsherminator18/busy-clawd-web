import assert from 'node:assert/strict'
import test from 'node:test'
import { createCrew, createTracker } from '../src/activity.ts'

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

test('tells a stopped response from a finished one, also when the page says so late', () => {
  const [done, stopped] = ['done', 'stopped'].map(ending => ({ generating: false, ending }))
  replay([
    [0, done, 'idle'],
    [10, generating, 'working'],
    [20, stopped, 'working', 180],
    [200, stopped, 'stopped'],
    [9000, ready, 'stopped'],
    [9010, generating, 'working'],
    [9020, ready, 'working', 180],
    [9200, ready, 'done'],
    [9300, stopped, 'stopped'],
  ])
})

test('is out of usage only while nothing is going on', () => {
  replay([
    [0, { generating: false, spent: true }, 'spent'],
    [10, { generating: true, spent: true }, 'working'],
    [20, { generating: false, spent: true }, 'working', 180],
    [200, { generating: false, spent: true }, 'spent'],
    [300, ready, 'done'],
  ])
})

test('stays with agents that go on after the response, and is done when they are', () => {
  const watching = { generating: false, ending: 'done', agents: 2, spent: true }
  replay([
    [0, { generating: true, agents: 2, step: 'code' }, 'code'],
    [10, watching, 'code', 180],
    [190, watching, 'team'],
    [9000, { generating: false, ending: 'done', agents: 0 }, 'done'],
  ])
})

test('the crew stays for a moment while the page talks about something else', () => {
  const crew = createCrew()
  const [two, none] = [{ agents: 2, hasShell: true }, { agents: 0, hasShell: false }]
  assert.deepEqual(crew.update(undefined, 0), { crew: none, delay: null })
  assert.deepEqual(crew.update(two, 100), { crew: two, delay: 5000 })
  assert.deepEqual(crew.update(undefined, 2100), { crew: two, delay: 3000 })
  assert.deepEqual(crew.update({ agents: 0, hasShell: true }, 2200).crew, { agents: 0, hasShell: true })
  assert.deepEqual(crew.update(undefined, 7200), { crew: none, delay: null })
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
