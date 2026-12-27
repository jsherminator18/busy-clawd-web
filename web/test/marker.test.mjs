import assert from 'node:assert/strict'
import test from 'node:test'
import { drawMarker } from '../src/marker.ts'

function canvasFixture(devicePixelRatio) {
  const operations = []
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
    ownerDocument: { defaultView: { devicePixelRatio } },
    getContext(kind) {
      assert.equal(kind, '2d')
      return context
    },
  }
  return { canvas, operations }
}

test('draws the marker at the bottom right and adjusts the backing store for DPR changes', () => {
  const { canvas, operations } = canvasFixture(1.25)
  drawMarker(canvas, 'idle')

  assert.deepEqual([canvas.width, canvas.height], [120, 60])
  assert.deepEqual(operations[0], ['transform', 1.25, 0, 0, 1.25, 0, 0])
  assert.deepEqual(operations[1], ['clear', 0, 0, 96, 48])
  assert.deepEqual(operations[2].slice(2), [68, 30, 28, 18])

  canvas.ownerDocument.defaultView.devicePixelRatio = 2
  operations.length = 0
  drawMarker(canvas, 'working')

  assert.deepEqual([canvas.width, canvas.height], [192, 96])
  assert.deepEqual(operations[0], ['transform', 2, 0, 0, 2, 0, 0])
  assert.deepEqual(operations[1], ['clear', 0, 0, 96, 48])
})

test('draws a different symbol for each activity', () => {
  const symbols = ['idle', 'working', 'replying', 'done'].map(activity => {
    const { canvas, operations } = canvasFixture(1)
    drawMarker(canvas, activity)
    return JSON.stringify(operations.slice(4))
  })
  assert.equal(new Set(symbols).size, 4)
})
