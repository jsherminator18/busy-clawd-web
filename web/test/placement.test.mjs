import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findComposer, positionCanvas } from '../src/placement.ts'

function element(ownerDocument, { left = 100, top = 300, width = 600, height = 100 } = {}) {
  return {
    ownerDocument,
    isConnected: true,
    checkVisibility: () => true,
    getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }),
  }
}

test('finds one visible composer and rejects ambiguous or absent matches', (context) => {
  const fixture = { documentElement: { clientWidth: 800, clientHeight: 600 } }
  const composer = element(fixture)
  const editor = element(fixture)
  editor.closest = (selector) => selector === 'fieldset' ? composer : null
  const hiddenEditor = { ...editor, checkVisibility: () => false }
  const unrelatedEditor = { ...editor, closest: () => null }
  const editors = [hiddenEditor, unrelatedEditor, editor]
  fixture.querySelectorAll = (selector) => {
    assert.equal(selector, '.ProseMirror[contenteditable="true"]')
    return editors
  }
  globalThis.document = fixture
  context.after(() => { delete globalThis.document })

  assert.equal(findComposer(), composer)

  const secondComposer = element(fixture)
  const secondEditor = {
    ...editor,
    closest: (selector) => selector === '[data-testid="chat-input"]' ? secondComposer : null,
  }
  editors.push(secondEditor)
  assert.equal(findComposer(), null)

  composer.isConnected = false
  assert.equal(findComposer(), secondComposer)

  editors.length = 0
  assert.equal(findComposer(), null)
})

test('places a fixed 96 × 48 canvas above the visible composer', () => {
  const ownerDocument = { documentElement: { clientWidth: 640, clientHeight: 480 } }
  const canvas = { style: {}, hidden: true }

  assert.equal(positionCanvas(canvas, element(ownerDocument)), true)
  assert.equal(canvas.hidden, false)
  assert.deepEqual(canvas.style, {
    position: 'fixed',
    pointerEvents: 'none',
    zIndex: '1000',
    width: '96px',
    height: '48px',
    left: '544px',
    top: '244px',
  })

  assert.equal(positionCanvas(canvas, element(ownerDocument, { top: 200 })), true)
  assert.equal(canvas.style.top, '144px')
})

test('hides the canvas when the anchor is detached, offscreen, or too close to an edge', () => {
  const ownerDocument = { documentElement: { clientWidth: 640, clientHeight: 480 } }
  const anchors = [
    { ...element(ownerDocument), isConnected: false },
    element(ownerDocument, { top: 480 }),
    element(ownerDocument, { top: 55 }),
    element(ownerDocument, { left: 550 }),
  ]
  for (const anchor of anchors) {
    const canvas = { style: {}, hidden: false }
    assert.equal(positionCanvas(canvas, anchor), false)
    assert.equal(canvas.hidden, true)
  }
})
