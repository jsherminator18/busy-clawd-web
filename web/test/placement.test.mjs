import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findComposer } from '../src/claude.ts'
import { positionCanvas } from '../src/placement.ts'

function element(ownerDocument, { left = 100, top = 300, width = 600, height = 100 } = {}) {
  return {
    ownerDocument,
    isConnected: true,
    querySelector: () => null,
    checkVisibility: () => true,
    getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }),
  }
}

test('finds one visible composer and rejects ambiguous or absent matches', (context) => {
  const fixture = { documentElement: { clientWidth: 800, clientHeight: 600 } }
  const composer = element(fixture)
  const editor = element(fixture)
  editor.closest = selector => selector.startsWith('fieldset') ? composer : null
  editor.matches = selector => selector === '.ProseMirror'
  const hiddenEditor = { ...editor, checkVisibility: () => false }
  const editors = [hiddenEditor, editor]
  fixture.querySelectorAll = () => editors
  globalThis.document = fixture
  context.after(() => { delete globalThis.document })

  assert.equal(findComposer(), composer)

  const secondComposer = element(fixture)
  const secondEditor = {
    ...editor,
    closest: (selector) => selector.startsWith('fieldset') ? secondComposer : null,
  }
  editors.push(secondEditor)
  assert.equal(findComposer(), null)

  editor.isConnected = false
  composer.isConnected = false
  assert.equal(findComposer(), secondComposer)

  editors.length = 0
  assert.equal(findComposer(), null)
})

test('places a fixed canvas on top of the visible composer, with room for minis on his left', () => {
  const ownerDocument = { documentElement: { clientWidth: 640, clientHeight: 480 } }
  const canvas = { style: {}, hidden: true }

  assert.equal(positionCanvas(canvas, element(ownerDocument), 300), 5)
  assert.equal(canvas.hidden, false)
  assert.deepEqual(canvas.style, {
    position: 'fixed',
    pointerEvents: 'none',
    zIndex: '0',
    width: '286px',
    height: '48px',
    left: '354px',
    top: '252px',
  })

  assert.equal(positionCanvas(canvas, element(ownerDocument), 200), 5)
  assert.equal(canvas.style.top, '152px')
  // In a narrower box there are fewer, down to just him.
  for (const [width, room] of [[96, 0], [133, 0], [134, 1], [248, 4]]) {
    assert.equal(positionCanvas(canvas, element(ownerDocument, { width }), 300), room)
    assert.equal(canvas.style.width, `${96 + room * 38}px`)
    assert.equal(canvas.style.left, `${100 + width - 96 - room * 38}px`)
  }
})

test('hides the canvas when the anchor is detached, offscreen, or too close to an edge', () => {
  const ownerDocument = { documentElement: { clientWidth: 640, clientHeight: 480 } }
  const anchors = [
    { ...element(ownerDocument), isConnected: false },
    element(ownerDocument, { top: 480 }),
    element(ownerDocument, { top: 47 }),
    element(ownerDocument, { left: 550 }),
  ]
  for (const anchor of anchors) {
    const canvas = { style: {}, hidden: false }
    assert.equal(positionCanvas(canvas, anchor, anchor.getBoundingClientRect().top), null)
    assert.equal(canvas.hidden, true)
  }
})
