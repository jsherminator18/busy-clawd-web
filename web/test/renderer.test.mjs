import assert from 'node:assert/strict'
import test from 'node:test'
import { createRenderer } from '../src/renderer.ts'

function fixture(scene = (activity, frame) => [[frame, 0, 1, 1, activity]]) {
  const operations = []
  const frames = []
  const callbacks = new Map()
  let now = 0
  let nextId = 0

  const view = {
    devicePixelRatio: 1,
    performance: { now: () => now },
    requestAnimationFrame(callback) {
      const id = nextId++
      callbacks.set(id, callback)
      return id
    },
    cancelAnimationFrame: id => callbacks.delete(id),
  }
  const context = {
    setTransform: (...args) => operations.push(['transform', ...args]),
    clearRect: (...args) => operations.push(['clear', ...args]),
    fillRect(...args) {
      operations.push(['fill', this.fillStyle, ...args])
    },
  }
  const canvas = {
    width: 300,
    height: 150,
    ownerDocument: { defaultView: view },
    getContext(kind) {
      assert.equal(kind, '2d')
      return context
    },
  }
  const renderer = createRenderer(canvas, 33, (activity, frame) => {
    frames.push([activity, frame])
    return scene(activity, frame)
  })

  function advance(timestamp) {
    now = timestamp
    const batch = [...callbacks.values()]
    callbacks.clear()
    for (const callback of batch) callback(timestamp)
  }

  return { renderer, canvas, view, operations, frames, callbacks, advance }
}

test('advances every 33 ms at 60 Hz and 120 Hz with one scheduled callback', () => {
  for (const hz of [60, 120]) {
    const { renderer, frames, operations, callbacks, advance } = fixture()
    renderer.show('working', false)

    for (let i = 1; i <= hz / 2; i++) {
      renderer.show('working', false)
      assert.equal(callbacks.size, 1)
      advance(i * 1000 / hz)
    }

    assert.deepEqual(frames, Array.from({ length: 16 }, (_, i) => ['working', i]))
    assert.equal(operations.filter(([kind]) => kind === 'clear').length, frames.length)
  }
})

test('draws parts in order and redraws an identical frame after a DPR change', () => {
  const { renderer, canvas, view, operations, frames, advance } = fixture(() => [
    [3, 5, 10, 15, '#002244'],
    [4, 6, 5, 7, '#ffddee'],
  ])
  view.devicePixelRatio = 1.25
  renderer.show('idle', false)

  assert.deepEqual([canvas.width, canvas.height], [120, 60])
  assert.deepEqual(operations, [
    ['transform', 1.25, 0, 0, 1.25, 0, 0],
    ['clear', 0, 0, 96, 48],
    ['fill', '#002244', 3, 5, 10, 15],
    ['fill', '#ffddee', 4, 6, 5, 7],
  ])

  operations.length = 0
  advance(33)
  assert.deepEqual(frames, [['idle', 0], ['idle', 1]])
  assert.deepEqual(operations, [])

  view.devicePixelRatio = 2
  advance(40)
  assert.deepEqual([canvas.width, canvas.height], [192, 96])
  assert.deepEqual(operations[0], ['transform', 2, 0, 0, 2, 0, 0])
  assert.equal(operations.length, 4)
  assert.equal(frames.length, 2)
})

test('resumes the paused pose, resets on activity changes and honors reduced motion', () => {
  const { renderer, frames, callbacks, advance } = fixture()
  renderer.show('idle', false)
  renderer.pause()
  assert.equal(callbacks.size, 0)
  renderer.show('idle', false)
  advance(45)

  renderer.pause()
  advance(1000)
  assert.equal(callbacks.size, 0)
  assert.deepEqual(frames, [['idle', 0], ['idle', 1]])

  renderer.show('idle', false)
  advance(1020)
  assert.equal(frames.length, 2)
  advance(1021)
  assert.deepEqual(frames.at(-1), ['idle', 2])

  renderer.show('working', false)
  assert.deepEqual(frames.at(-1), ['working', 0])
  assert.equal(callbacks.size, 1)
  advance(1060)
  assert.deepEqual(frames.at(-1), ['working', 1])

  renderer.show('working', true)
  assert.deepEqual(frames.at(-1), ['working', 0])
  assert.equal(callbacks.size, 0)
  advance(2000)
  renderer.show('working', true)
  assert.equal(callbacks.size, 0)
  assert.deepEqual(frames.at(-1), ['working', 0])

  renderer.show('working', false)
  advance(2033)
  assert.deepEqual(frames.at(-1), ['working', 1])
})

test('returns null when a 2D context is unavailable', () => {
  const { canvas } = fixture()
  canvas.getContext = () => null
  assert.equal(createRenderer(canvas, 33, () => []), null)
})
