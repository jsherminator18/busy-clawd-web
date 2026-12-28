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

test('is offline only while nothing is going on, whatever else there is', () => {
  const lost = { generating: false, offline: true, ending: 'stopped' }
  replay([
    [0, { ...lost, spent: true, agents: 1 }, 'offline'],
    [10, { generating: true, offline: true }, 'working'],
    [20, lost, 'working', 180],
    [200, lost, 'offline'],
    // How the response ended before that is long over.
    [210, { generating: false, ending: 'stopped' }, 'idle'],
    [220, generating, 'working'],
    [230, ready, 'working', 180],
    [410, ready, 'done'],
  ])
})

test('is only glad about compacting that worked', () => {
  const compact = { generating: true, step: 'compact' }
  const after = (...entries) => replay([[0, compact, 'compact'], [10, ready, 'compact', 180], ...entries])
  // The page can still say how the response before that ended.
  after([190, { generating: false, ending: 'done' }, 'compacted'], [200, { generating: false, ending: 'done' }, 'compacted'], [210, generating, 'working'])
  after([190, { generating: false, hasError: true }, 'idle'], [200, ready, 'idle'])
  after([190, { generating: false, ending: 'stopped' }, 'stopped'])
  // It can say later that it didn't work.
  after([190, ready, 'compacted'], [500, { generating: false, hasError: true }, 'idle'], [600, ready, 'idle'])
  // Work that goes on is celebrated as ever.
  after([20, generating, 'working'], [30, ready, 'working', 180], [210, ready, 'done'])
})

test('is out of usage only while nothing is going on', () => {
  replay([
    [0, { generating: false, spent: true }, 'spent'],
    [10, { generating: true, spent: true }, 'working'],
    [20, { generating: false, spent: true }, 'working', 180],
    [200, { generating: false, spent: true }, 'spent'],
    [300, ready, 'idle'],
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
  const none = { agents: 0, hasShell: false }
  const two = { agents: 2, hasShell: true }
  assert.deepEqual(crew.update(undefined, 0), { crew: none, delay: null })
  assert.deepEqual(crew.update({ agents: 2, commands: 1, started: 2 }, 100), { crew: two, delay: 5000 })
  assert.deepEqual(crew.update(undefined, 2100), { crew: two, delay: 3000 })
  assert.deepEqual(crew.update({ agents: 0, commands: 1, started: 2 }, 2200).crew, { agents: 0, hasShell: true })
  assert.deepEqual(crew.update(undefined, 7200), { crew: none, delay: null })
})

test('tells agents from commands when the page only counts tasks, and brings nobody back', () => {
  const follow = steps => {
    const crew = createCrew()
    steps.forEach(([seen, agents, hasShell], i) =>
      assert.deepEqual(crew.update(seen, i * 1000).crew, { agents, hasShell }, `step ${i}`))
  }
  // Two agents and a command. As each agent finishes, Claude says so in a short response.
  follow([
    [{ tasks: 1, started: 1 }, 1, false],
    [{ tasks: 3, started: 2 }, 2, true],
    [{ agents: 2, commands: 1, started: 2 }, 2, true],
    [{ agents: 1, commands: 1, started: 2 }, 1, true],
    [{ tasks: 2, started: 2 }, 1, true],
    [{ agents: 1, commands: 1, started: 2 }, 1, true],
    [{ agents: 0, commands: 1, started: 2 }, 0, true],
    [{ tasks: 1, started: 2 }, 0, true],
    [{ agents: 0, commands: 1, started: 2 }, 0, true],
  ])
  // More of either can start in the meantime.
  follow([
    [{ agents: 1, commands: 1, started: 2 }, 1, true],
    [{ tasks: 3, started: 2 }, 1, true],
    [{ tasks: 3, started: 3 }, 2, true],
    [{ tasks: 4, started: 4 }, 3, true],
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

test('says how a background command ended, going by a new row only', () => {
  const [running, first, second] = [{ agents: 0, commands: 1, started: 0 }, {}, {}]
  const crew = createCrew()
  const at = (seen, time, notice) => crew.update(seen, time, notice).crew
  assert.deepEqual(at(undefined, 0, { row: first, how: 'failed' }), { agents: 0, hasShell: false })
  assert.deepEqual(at(running, 10, { row: first, how: 'failed' }), { agents: 0, hasShell: true })
  assert.deepEqual(at(undefined, 6000, { row: first, how: 'failed' }), { agents: 0, hasShell: false })
  assert.deepEqual(at(undefined, 6100, { row: second, how: 'failed' }), { agents: 0, hasShell: false, shellEnd: 'failed' })
  assert.deepEqual(at(running, 7000, { row: second, how: 'failed' }), { agents: 0, hasShell: true })
  assert.deepEqual(at(undefined, 7100, { row: second, how: 'failed' }), { agents: 0, hasShell: true })
  // With one command there is no wait. With more, another one may still be running.
  const third = {}
  assert.deepEqual(at(undefined, 7200, { row: third, how: 'stopped' }), { agents: 0, hasShell: false, shellEnd: 'stopped' })
  assert.deepEqual(at({ agents: 0, commands: 2, started: 0 }, 8000, { row: third }), { agents: 0, hasShell: true })
  assert.deepEqual(at(undefined, 8100, { row: {} }), { agents: 0, hasShell: true })
})

test('nothing is over while the end of the transcript is out of view', () => {
  const crew = createCrew()
  const both = { agents: 1, hasShell: true }
  assert.deepEqual(crew.update({ agents: 1, commands: 1, started: 1 }, 0).crew, both)
  // An earlier row can turn up again there.
  assert.deepEqual(crew.update(undefined, 60000, { row: {}, how: 'failed' }, true), { crew: both, delay: null })
  assert.deepEqual(crew.update(undefined, 60100).crew, both)
  assert.deepEqual(crew.update(undefined, 65000).crew, { agents: 0, hasShell: false })
})
